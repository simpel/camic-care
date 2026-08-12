import "server-only";
import { createHash } from "node:crypto";
import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import type { Defer } from "../run-llm";
import { computeEffectiveness } from "./effectiveness";
import type { InsightKind } from "./kinds";
import { computeOverview } from "./overview";
import { computePatterns } from "./patterns";
import { computeThemes } from "./themes";
import {
  EffectivenessInsightSchema,
  OverviewInsightSchema,
  PatternsInsightSchema,
  ThemesInsightSchema,
  type EffectivenessInsight,
  type OverviewInsight,
  type PatternsInsight,
  type ThemesInsight,
} from "./types";

/** A cached row younger than this is served as-is without recomputing,
 * even if entitled — insights are expensive LLM calls, not live queries. */
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type InsightPayloadFor<K extends InsightKind> = K extends "overview"
  ? OverviewInsight
  : K extends "themes"
    ? ThemesInsight
    : K extends "effectiveness"
      ? EffectivenessInsight
      : PatternsInsight;

export type GetInsightResult<K extends InsightKind> = {
  payload: InsightPayloadFor<K>;
  computedAt: Date;
  /** True when this is a cached-but-outdated (or inputs changed) payload
   * served because the user currently can't trigger a recompute (e.g. out
   * of included AI usage) — never true for a value just freshly computed. */
  stale: boolean;
};

const SCHEMAS = {
  overview: OverviewInsightSchema,
  themes: ThemesInsightSchema,
  effectiveness: EffectivenessInsightSchema,
  patterns: PatternsInsightSchema,
} as const;

const COMPUTE: Record<
  InsightKind,
  (userId: string, windowDays: number, opts?: { defer?: Defer }) => Promise<unknown>
> = {
  overview: computeOverview,
  themes: computeThemes,
  effectiveness: computeEffectiveness,
  patterns: computePatterns,
};

/**
 * Fingerprints the data an insight is computed from: row counts and the
 * most recent timestamp across the Claude conversation summaries, in-app
 * chat threads, mood check-ins, and technique usages in the window — the
 * same source-agnostic set the corpus is built from (see corpus.ts). A
 * cached Insight row is only considered fresh if this hash still matches
 * what it was computed against — any new session on either surface, a new
 * chat message (which bumps its thread's updatedAt), a check-in, or a
 * technique usage in the window changes the hash and forces a recompute
 * (subject to entitlement — see getInsight below).
 */
async function fingerprint(profileId: string, windowDays: number): Promise<string> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const createdWhere = { profileId, createdAt: { gte: since } };

  const [summaries, threads, checkins, usages] = await Promise.all([
    prisma.conversationSummary.aggregate({
      where: { profileId, source: "claude", createdAt: { gte: since } },
      _count: true,
      _max: { createdAt: true },
    }),
    prisma.chatThread.aggregate({
      where: { profileId, updatedAt: { gte: since } },
      _count: true,
      _max: { updatedAt: true },
    }),
    prisma.moodCheckin.aggregate({ where: createdWhere, _count: true, _max: { createdAt: true } }),
    prisma.techniqueUsage.aggregate({ where: createdWhere, _count: true, _max: { createdAt: true } }),
  ]);

  const fingerprintParts = [
    summaries._count,
    summaries._max.createdAt?.toISOString() ?? "",
    threads._count,
    threads._max.updatedAt?.toISOString() ?? "",
    checkins._count,
    checkins._max.createdAt?.toISOString() ?? "",
    usages._count,
    usages._max.createdAt?.toISOString() ?? "",
  ].join("|");

  return createHash("sha256").update(fingerprintParts).digest("hex");
}

/**
 * Reads (and, when needed/allowed, recomputes) one insight for a user.
 * **Cron-only** — the only call site is the daily insights-refresh cron
 * (`apps/web/app/api/cron/insights-refresh`), plus `reports/generate.ts`
 * (itself only ever invoked from a cron). Nothing on a request/response
 * path (a chat turn, an MCP tool call) may call this — LLM spend belongs on
 * a schedule, not behind a tool call. Tool-facing reads use
 * `getCachedInsightWithMeta` instead, which never computes.
 *
 * - A cached row is returned as-is (`stale: false`) if its `inputHash`
 *   still matches the current data fingerprint and it's younger than
 *   `CACHE_TTL_MS`.
 * - Otherwise, if the user can't currently make LLM calls
 *   (`getEntitlements(userId).canUseLlm` is false — free plan, or out of
 *   included AI usage with overage off), the stale cached row is returned
 *   with `stale: true`, or `null` if there's no cached row at all.
 * - Otherwise the relevant compute function runs, the result is upserted
 *   into the Insight table, and it's returned fresh.
 *
 * A cached payload that fails schema validation (e.g. shape drift from an
 * older version of this pipeline) is treated as a cache miss, not an
 * error — it's discarded and recomputed under the same entitlement rules
 * as an outdated hash would be.
 */
export async function refreshInsight<K extends InsightKind>(
  userId: string,
  kind: K,
  windowDays = 90,
  opts?: { defer?: Defer },
): Promise<GetInsightResult<K> | null> {
  const schema = SCHEMAS[kind];
  const profileId = await resolveProfileId(userId);

  const [inputHash, cached] = await Promise.all([
    fingerprint(profileId, windowDays),
    prisma.insight.findUnique({
      where: { profileId_kind_windowDays: { profileId, kind, windowDays } },
    }),
  ]);

  const parseCached = (): InsightPayloadFor<K> | null => {
    if (!cached) return null;
    const result = schema.safeParse(cached.payload);
    return result.success ? (result.data as InsightPayloadFor<K>) : null;
  };

  const cacheIsFresh =
    !!cached &&
    cached.inputHash === inputHash &&
    Date.now() - cached.computedAt.getTime() < CACHE_TTL_MS;

  if (cacheIsFresh) {
    const payload = parseCached();
    if (payload) {
      return { payload, computedAt: cached.computedAt, stale: false };
    }
    // Fell through: cached payload didn't parse, treat as a cache miss.
  }

  const entitlements = await getEntitlements(userId);
  if (!entitlements.canUseLlm) {
    const payload = parseCached();
    if (payload && cached) {
      return { payload, computedAt: cached.computedAt, stale: true };
    }
    return null;
  }

  const compute = COMPUTE[kind] as (
    userId: string,
    windowDays: number,
    opts?: { defer?: Defer },
  ) => Promise<InsightPayloadFor<K>>;
  const computed = await compute(userId, windowDays, opts);
  const payload = schema.parse(computed) as InsightPayloadFor<K>;

  const row = await prisma.insight.upsert({
    where: { profileId_kind_windowDays: { profileId, kind, windowDays } },
    create: {
      profileId,
      kind,
      windowDays,
      payload: payload as unknown as Prisma.InputJsonValue,
      inputHash,
    },
    update: {
      payload: payload as unknown as Prisma.InputJsonValue,
      inputHash,
      computedAt: new Date(),
    },
  });

  return { payload, computedAt: row.computedAt, stale: false };
}

/**
 * Reads whatever is currently cached for one insight kind, if anything —
 * never triggers a recompute (no LLM call), regardless of staleness or
 * entitlement. For callers that want a cheap, best-effort peek at existing
 * data (e.g. a login greeting) rather than the authoritative, possibly
 * LLM-computing `getInsight`. Returns `null` if there's no cached row, or if
 * the cached payload fails schema validation.
 */
export async function getCachedInsight<K extends InsightKind>(
  userId: string,
  kind: K,
  windowDays = 90,
): Promise<InsightPayloadFor<K> | null> {
  const profileId = await resolveProfileId(userId);
  const cached = await prisma.insight.findUnique({
    where: { profileId_kind_windowDays: { profileId, kind, windowDays } },
  });
  if (!cached) return null;
  const result = SCHEMAS[kind].safeParse(cached.payload);
  return result.success ? (result.data as InsightPayloadFor<K>) : null;
}

/**
 * Same pure read as `getCachedInsight`, plus `computedAt`/`stale` — for the
 * chat and MCP `insights_get` tools, whose output shape (payload +
 * freshness) is a UI/model-facing contract. `stale` here is purely
 * time-based (older than `CACHE_TTL_MS`) rather than fingerprint-based: a
 * tool-facing read must never compute a fingerprint just to decide whether
 * to say "this might be outdated" — that's the insights-refresh cron's job.
 */
export async function getCachedInsightWithMeta<K extends InsightKind>(
  userId: string,
  kind: K,
  windowDays = 90,
): Promise<GetInsightResult<K> | null> {
  const profileId = await resolveProfileId(userId);
  const cached = await prisma.insight.findUnique({
    where: { profileId_kind_windowDays: { profileId, kind, windowDays } },
  });
  if (!cached) return null;
  const result = SCHEMAS[kind].safeParse(cached.payload);
  if (!result.success) return null;
  return {
    payload: result.data as InsightPayloadFor<K>,
    computedAt: cached.computedAt,
    stale: Date.now() - cached.computedAt.getTime() >= CACHE_TTL_MS,
  };
}
