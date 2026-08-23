import { prisma } from "../index";
import { resolveProfileId } from "./profile";

export type TechniqueRef = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  bestForSummary: string | null;
};

/**
 * Lean, non-side-effecting slug lookup for resolving a technique's id
 * before a foreign-key write (e.g. ChatThread.techniqueId). Unlike
 * getTechnique, this must not bump usageCount/log TechniqueUsage.
 */
export async function resolveTechniqueRef(slug: string): Promise<TechniqueRef | null> {
  return prisma.technique.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, tagline: true, bestForSummary: true },
  });
}

/** The technique facts a session surface shows about the exercise it's
 * running — everything `session-technique.tsx` (apps/web) draws in the
 * dialog header and in the strip above the transcript.
 *
 * Deliberately not `TechniqueDetail`: that one bumps `usageCount` and logs a
 * `TechniqueUsage` row, which opening a session already did once — and it
 * carries the clinical `prompt`, which is for the model, never the screen.
 */
export type SessionTechniqueSummary = {
  slug: string;
  name: string;
  tagline: string | null;
  bestForSummary: string | null;
  /** Provenance ("CBT", "DBT", "ACT") — the one thing that tells someone
   * *what kind* of thing they're about to do, and the first chip drawn. */
  school: string;
  area: string;
  durationMinutesMin: number;
  durationMinutesMax: number;
  effort: string;
  modality: string;
};

const SESSION_TECHNIQUE_SUMMARY_SELECT = {
  slug: true,
  name: true,
  tagline: true,
  bestForSummary: true,
  school: { select: { name: true } },
  area: { select: { name: true } },
  durationMinutesMin: true,
  durationMinutesMax: true,
  effort: true,
  modality: true,
} as const;

type SessionTechniqueSummaryRow = {
  slug: string;
  name: string;
  tagline: string | null;
  bestForSummary: string | null;
  school: { name: string };
  area: { name: string };
  durationMinutesMin: number;
  durationMinutesMax: number;
  effort: string;
  modality: string;
};

function toSessionTechniqueSummary(row: SessionTechniqueSummaryRow): SessionTechniqueSummary {
  const { school, area, ...rest } = row;
  return { ...rest, school: school.name, area: area.name };
}

/**
 * The brief for one technique, by slug — what a session opened from a card
 * tap or a technique page hands its own UI, and what
 * `GET /api/techniques/[slug]/session-brief` re-fetches for a session
 * reopened from a start row persisted before this existed (that row only
 * ever stored the technique's *name*).
 *
 * Read-only and usage-free, same contract as `resolveTechniqueRef` above:
 * drawing a header is not using a technique.
 */
export async function getSessionTechniqueSummary(
  slug: string,
): Promise<SessionTechniqueSummary | null> {
  const row = await prisma.technique.findUnique({
    where: { slug },
    select: SESSION_TECHNIQUE_SUMMARY_SELECT,
  });
  return row ? toSessionTechniqueSummary(row) : null;
}

/** The same brief by technique id, for the paths that already resolved the
 * technique for a foreign-key write (`ChatThread.techniqueId`) and would
 * otherwise have to carry a slug around just to look it up again. */
export async function getSessionTechniqueSummaryById(
  id: string,
): Promise<SessionTechniqueSummary | null> {
  const row = await prisma.technique.findUnique({
    where: { id },
    select: SESSION_TECHNIQUE_SUMMARY_SELECT,
  });
  return row ? toSessionTechniqueSummary(row) : null;
}

/**
 * The line a session opens on when nobody (human or model) has typed
 * anything into it yet — shared by every entry point that starts a fresh
 * technique session — `startSessionForTechnique` from a technique page, the
 * chat card's start button via `POST /api/chat/sessions`, a session
 * invite's click route — so the assistant's first word is the same
 * regardless of which one opened it.
 *
 * `context` is optional because not every entry point has any: a cold
 * click on a technique's own detail page has no prior conversation to draw
 * from, so `startSessionForTechnique` never passes one. A start from the chat
 * card does: the model wrote that sentence onto the card as
 * `techniques_search`'s `context`, and the tap posts it back — which is what
 * lets a session open already grounded in the conversation instead of
 * re-asking. It's appended as its own sentence
 * rather than woven into the lead-in, since it's the caller's own
 * free-written text, not a fixed phrase this function controls the
 * grammar of.
 */
export function techniqueSessionOpener(
  name: string,
  tagline: string | null,
  bestForSummary: string | null,
  context?: string | null,
): string {
  const lead = tagline || bestForSummary;
  const intro = lead
    ? `Let's work through **${name}** together — ${lead}`
    : `Let's work through **${name}** together.`;
  return context ? `${intro} ${context}` : intro;
}

export type TechniqueSummary = { slug: string; name: string; description: string };

/**
 * Lean, non-mutating summary for a hover/preview card (name + one-line
 * description). Unlike getTechnique it does not bump usageCount or log a
 * TechniqueUsage row — it's used to enrich inline links in /learn articles,
 * which are reads, not usage.
 */
export async function getTechniqueSummary(
  slug: string,
): Promise<TechniqueSummary | null> {
  return prisma.technique.findUnique({
    where: { slug },
    select: { slug: true, name: true, description: true },
  });
}

export type TechniqueDetail = {
  slug: string;
  name: string;
  description: string;
  prompt: string;
  area: string;
  school: string;
  indications: string | null;
  contraindications: string | null;
  differentiator: string | null;
  /** Derived from this technique's `utterance` cues, not a stored column.
   *
   * `Technique.triggerExamples` is gone — cues replaced it — but this key is a
   * compatibility contract on `@repo/mcp`'s free `techniques_get` tool, which
   * already-connected assistants parse (see packages/mcp/AGENTS.md). Deriving
   * it costs one join and keeps that promise; the `utterance` kind is exactly
   * what the old array held. */
  triggerExamples: string[];
  /** Facets, exposed so both the MCP tool and the library page can say how long
   * something takes and what state it's for without a second query. */
  intensity: { min: number; max: number };
  durationMinutes: { min: number; max: number };
  effort: string;
  modality: string;
  variables: {
    name: string;
    label: string;
    type: string;
    description: string;
    required: boolean;
    options: string[];
  }[];
};

export type TechniqueUsageSource = "app" | "mcp";

/**
 * Fetches the full technique record and records usage (increments the
 * technique's usageCount, and — when `userId` is known — logs a
 * TechniqueUsage row tagged with `source`). `userId` is optional because
 * techniques_get is callable without authentication.
 */
export async function getTechnique(
  slug: string,
  userId?: string,
  source: TechniqueUsageSource = "app",
): Promise<TechniqueDetail | null> {
  const technique = await prisma.technique.findUnique({
    where: { slug },
    include: {
      area: true,
      school: true,
      variables: { orderBy: { order: "asc" } },
      // Only the user-voice cues. The projected `indication`/`summary` ones are
      // copies of `indications`/`tagline`, both of which are already on this
      // record, so including them would repeat the same prose twice.
      cues: {
        where: { kind: "utterance" },
        orderBy: { createdAt: "asc" },
        select: { text: true },
      },
    },
  });
  if (!technique) return null;

  const profileId = userId ? await resolveProfileId(userId) : undefined;

  await prisma.$transaction([
    prisma.technique.update({
      where: { slug },
      data: { usageCount: { increment: 1 } },
    }),
    ...(profileId
      ? [prisma.techniqueUsage.create({ data: { profileId, techniqueId: technique.id, source } })]
      : []),
  ]);

  return {
    slug: technique.slug,
    name: technique.name,
    description: technique.description,
    prompt: technique.prompt,
    area: technique.area.name,
    school: technique.school.name,
    indications: technique.indications,
    contraindications: technique.contraindications,
    differentiator: technique.differentiator,
    triggerExamples: technique.cues.map((cue) => cue.text),
    intensity: { min: technique.intensityMin, max: technique.intensityMax },
    durationMinutes: {
      min: technique.durationMinutesMin,
      max: technique.durationMinutesMax,
    },
    effort: technique.effort,
    modality: technique.modality,
    variables: technique.variables.map((v) => ({
      name: v.name,
      label: v.label,
      type: v.type,
      description: v.description,
      required: v.required,
      options: v.options,
    })),
  };
}
