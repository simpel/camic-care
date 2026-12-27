import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { formatTagPhrase } from "@repo/db/constants";
import { z } from "zod";
import { buildCorpusEntry } from "../redact";
import { getModel } from "../models";
import { runGenerateObject, type Defer } from "../run-llm";
import { buildSessionCorpus } from "./corpus";
import { DAY_MS } from "./stats";

/** How long a generated vocabulary stays usable even when the underlying
 * history hasn't changed. Tag vocabularies should drift slowly — someone's
 * recurring themes are not a daily-changing thing — so this is deliberately
 * longer than the insight cache's week. */
const TTL_MS = 30 * DAY_MS;

/** Window of history the vocabulary is derived from. */
export const CHECKIN_TAG_WINDOW_DAYS = 90;

/** Below this many corpus entries there isn't enough of the user's own
 * material to name anything specific to them, and a generated list would
 * just be a guess dressed up as personalization. Better to offer nothing. */
const MIN_CORPUS_ENTRIES = 3;

const MIN_TAGS = 3;
const MAX_TAGS = 8;
/** Tags are chips in a narrow column, and a tag nobody can read at a glance
 * defeats the point of one-tap tagging. */
const MAX_TAG_LENGTH = 24;

const VocabularySchema = z.object({
  tags: z.array(z.string().min(1)).default([]),
});

/** Fingerprint of the rows the vocabulary was derived from, so it is only
 * regenerated when the user's history actually moved — same idea as
 * `fingerprint` in get-insight.ts, narrowed to the two sources that feed the
 * prompt below. */
async function fingerprint(profileId: string, windowDays: number): Promise<string> {
  const since = new Date(Date.now() - windowDays * DAY_MS);
  const [summaries, threads, checkins] = await Promise.all([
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
    prisma.moodCheckin.aggregate({
      where: { profileId, createdAt: { gte: since }, note: { not: null } },
      _count: true,
      _max: { createdAt: true },
    }),
  ]);

  return createHash("sha256")
    .update(
      JSON.stringify([
        windowDays,
        summaries._count,
        summaries._max.createdAt,
        threads._count,
        threads._max.updatedAt,
        checkins._count,
        checkins._max.createdAt,
      ]),
    )
    .digest("hex");
}

/** Normalizes model output into short, distinct, lower-case chips. The model
 * is asked for this shape, but nothing downstream should depend on it having
 * complied — models reliably reach for slug shape ("sleep_troubles") for
 * anything that looks like a tag, and these strings are stored verbatim and
 * shown to the person they're about, so the de-slugging happens here rather
 * than being left to every reader. */
function normalize(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const candidate of raw) {
    const tag = formatTagPhrase(candidate).toLowerCase();
    if (!tag || tag.length > MAX_TAG_LENGTH || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length === MAX_TAGS) break;
  }
  return out;
}

function buildPrompt(corpusLines: string[]): string {
  return [
    `Below is a redacted corpus of one person's therapy sessions and mood ` +
      `check-in notes from the last ${CHECKIN_TAG_WINDOW_DAYS} days, one entry per line, ` +
      `each prefixed with the day it happened ("YYYY-MM-DD: text"). Personal identifiers ` +
      `have already been stripped — do not attempt to infer names or contact details.`,
    "",
    "Corpus:",
    ...corpusLines,
    "",
    `Task: propose between ${MIN_TAGS} and ${MAX_TAGS} short labels this person could tag ` +
      `a future mood check-in with, so that tagging takes one tap instead of writing a note.`,
    "",
    "Rules:",
    `- Each label is 1-3 words, lower case, at most ${MAX_TAG_LENGTH} characters. Plain ` +
      'words separated by spaces, never a slug ("sleep troubles", not "sleep_troubles"). ' +
      "These are read by a person, not parsed.",
    "- Name recurring, concrete parts of THIS person's life that plausibly move their mood " +
      "(a relationship, a responsibility, a habit, a symptom). Not moods themselves — " +
      '"anxious" is a rating, not a tag.',
    "- Only propose something the corpus actually supports. Fewer, accurate labels beat a " +
      "padded list. If the corpus barely supports any, return only the ones it does.",
    "- No diagnoses, no clinical terms, no judgements. These are neutral labels the person " +
      "reads about themselves every day.",
  ].join("\n");
}

export type CheckinTagVocabulary = {
  tags: string[];
  computedAt: Date;
};

/**
 * The tags this profile is offered, if any have been generated. A plain
 * cached read: never computes, never calls a model, safe on any render path
 * and for any tier. Returns `null` when nothing has been generated yet,
 * which the UI shows as "no tags" rather than falling back to a generic list.
 */
export async function getCheckinTagVocabulary(
  userId: string,
): Promise<CheckinTagVocabulary | null> {
  const profileId = await resolveProfileId(userId);
  const row = await prisma.checkinTagVocabulary.findUnique({
    where: { profileId },
    select: { tags: true, computedAt: true },
  });
  if (!row || row.tags.length === 0) return null;
  return { tags: row.tags, computedAt: row.computedAt };
}

/**
 * Regenerates this profile's check-in tag vocabulary if it is missing, stale
 * (older than `TTL_MS`), or derived from history that has since changed.
 * One `runGenerateObject` call, which enforces the paid + token gate itself
 * via `assertLlmAllowed` — so a free user's call throws rather than silently
 * spending, and callers are expected to only reach here for paid users.
 *
 * Never throws for want of material: below `MIN_CORPUS_ENTRIES` it records an
 * empty vocabulary against the current fingerprint, so the user is offered no
 * tags and nothing retries the call until their history actually grows.
 *
 * Its own fingerprint/TTL gate makes most calls a cheap no-op, so callers
 * (the checkins_save chat tool) can call it inline after a save rather than
 * needing to defer it off a render path the way an earlier page-driven
 * version of this used to.
 */
export async function refreshCheckinTagVocabulary(
  userId: string,
  opts?: { defer?: Defer },
): Promise<string[]> {
  const profileId = await resolveProfileId(userId);
  const hash = await fingerprint(profileId, CHECKIN_TAG_WINDOW_DAYS);

  const cached = await prisma.checkinTagVocabulary.findUnique({ where: { profileId } });
  const fresh =
    cached?.inputHash === hash && Date.now() - cached.computedAt.getTime() < TTL_MS;
  if (cached && fresh) return cached.tags;

  const [sessions, notedCheckins] = await Promise.all([
    buildSessionCorpus(userId, CHECKIN_TAG_WINDOW_DAYS),
    prisma.moodCheckin.findMany({
      where: {
        profileId,
        note: { not: null },
        createdAt: { gte: new Date(Date.now() - CHECKIN_TAG_WINDOW_DAYS * DAY_MS) },
      },
      orderBy: { createdAt: "asc" },
      select: { note: true, createdAt: true },
    }),
  ]);

  const corpusLines = [
    ...sessions.map((entry) => buildCorpusEntry(entry.createdAt, entry.text)),
    ...notedCheckins.map((c) => buildCorpusEntry(c.createdAt, c.note ?? "")),
  ].filter((line) => line.trim().length > 0);

  let tags: string[] = [];
  let model: string | null = null;

  if (corpusLines.length >= MIN_CORPUS_ENTRIES) {
    const result = await runGenerateObject({
      userId,
      feature: "checkin_tags",
      schema: VocabularySchema,
      prompt: buildPrompt(corpusLines),
      defer: opts?.defer,
    });
    tags = normalize(result.tags);
    // Recorded for debugging which model produced a given vocabulary;
    // runGenerateObject returns the parsed object, so read the resolved model
    // from the same place it does.
    ({ modelId: model } = await getModel("checkin_tags"));
  }

  await prisma.checkinTagVocabulary.upsert({
    where: { profileId },
    create: { profileId, tags, inputHash: hash, model },
    update: { tags, inputHash: hash, model, computedAt: new Date() },
  });

  return tags;
}
