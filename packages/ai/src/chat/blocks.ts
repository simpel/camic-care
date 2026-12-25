import "server-only";
import {
  DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
  MAX_CHECKIN_TREND_WINDOW_DAYS,
  MAX_UNIFIED_SESSIONS,
  getCheckinTrend,
  getSubscriptionWithTier,
  getTechniqueForSuggestion,
  listGoals,
  listNarrativeReports,
  listRecentCheckins,
  listUnifiedSessions,
} from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import { getCachedInsightWithMeta } from "../insights/get-insight";
import type { InsightKind } from "../insights/kinds";
import { INSIGHT_VIEWS } from "./openui";
import { billingUrl, sessionUrl } from "./urls";

/**
 * The data behind the reply components that show someone's own history.
 *
 * One loader per component, used twice: the browser fetches it to draw the
 * component (`GET /api/chat/blocks`), and the matching chat tool returns it so
 * the model talks about the same thing. The shapes are what the cards in
 * `@repo/ui/chat-cards` read, so changing one means changing its card.
 */

export async function loadMoodTrend(userId: string, days?: number) {
  const window = Number.isFinite(days) ? Math.round(days!) : DEFAULT_CHECKIN_TREND_WINDOW_DAYS;
  return getCheckinTrend(userId, Math.min(Math.max(window, 7), MAX_CHECKIN_TREND_WINDOW_DAYS));
}

export async function loadRecentCheckins(userId: string, limit?: number) {
  const checkins = await listRecentCheckins(userId, limit);
  return { checkins: checkins.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })) };
}

/** Cache only. The daily refresh computes insights; looking never does. */
export async function loadInsight(userId: string, kind: InsightKind) {
  const result = await getCachedInsightWithMeta(userId, kind);
  if (!result) return { kind, empty: true as const };
  return {
    kind,
    empty: false as const,
    payload: result.payload,
    computedAt: result.computedAt.toISOString(),
    stale: result.stale,
  };
}

export async function loadGoals(userId: string, limit?: number) {
  const goals = await listGoals(userId, limit);
  return {
    goals: goals.map((g) => ({
      ...g,
      firstMentioned: g.firstMentioned.toISOString(),
      lastMentioned: g.lastMentioned.toISOString(),
      createdAt: g.createdAt.toISOString(),
    })),
  };
}

export async function loadReports(userId: string, limit?: number) {
  const reports = await listNarrativeReports(userId, limit);
  return {
    reports: reports.map((r) => ({
      ...r,
      periodStart: r.periodStart.toISOString(),
      periodEnd: r.periodEnd.toISOString(),
      sentAt: r.sentAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function loadPastSessions(userId: string, limit: number = MAX_UNIFIED_SESSIONS) {
  const sessions = await listUnifiedSessions(userId, limit);
  return sessions.map((s) => ({
    id: s.id,
    title: s.title,
    createdAt: s.date.toISOString(),
    status: s.status,
    technique: s.technique,
    url: sessionUrl(s),
  }));
}

export async function loadPlan(userId: string) {
  const [entitlements, subscription] = await Promise.all([
    getEntitlements(userId),
    getSubscriptionWithTier(userId),
  ]);
  return {
    tierName: subscription?.tier.name ?? "Free",
    hasSubscription: Boolean(subscription),
    creditsBalance: entitlements.creditsBalance,
    tierCredits: subscription?.tier.credits ?? 0,
    periodEnd: entitlements.periodEnd,
    cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
    status: entitlements.status,
    url: billingUrl(),
  };
}

/** Null for a slug that isn't in the catalogue, so one the model made up draws
 * nothing instead of a button that fails. */
export async function loadSessionSuggestion(userId: string, slug: string) {
  return getTechniqueForSuggestion(userId, slug);
}

const BLOCKS = {
  MoodTrend: (userId, params) => {
    const days = params.get("days");
    return loadMoodTrend(userId, days ? Number(days) : undefined);
  },
  RecentCheckins: (userId) => loadRecentCheckins(userId),
  Insight: async (userId, params) => {
    const view = INSIGHT_VIEWS.find((v) => v === params.get("view"));
    return view ? loadInsight(userId, view) : null;
  },
  Goals: (userId) => loadGoals(userId),
  PastSessions: (userId) => loadPastSessions(userId),
  SessionSuggestion: async (userId, params) => {
    const slug = params.get("slug");
    return slug ? loadSessionSuggestion(userId, slug) : null;
  },
  Reports: (userId) => loadReports(userId),
  Plan: (userId) => loadPlan(userId),
} satisfies Record<string, (userId: string, params: URLSearchParams) => Promise<unknown>>;

export type ChatBlockName = keyof typeof BLOCKS;

export function isChatBlockName(name: string): name is ChatBlockName {
  return Object.hasOwn(BLOCKS, name);
}

/** Null means there is nothing to draw. */
export async function loadChatBlock(
  userId: string,
  name: ChatBlockName,
  params: URLSearchParams,
): Promise<unknown> {
  return BLOCKS[name](userId, params);
}
