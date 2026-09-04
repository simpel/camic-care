/**
 * How much cue drafting one run of `/api/cron/cue-drafting` is allowed to do,
 * and which of the candidates it got back are worth writing.
 *
 * Pure and synchronous on purpose, the same split (and for the same reason) as
 * `../retrieval-calibration/decide.ts` and the decision layer's pure modules: the
 * arithmetic that decides how much unattended work happens — and how much
 * unattended *spending* — should be the cheapest part of the system to test. Not
 * one line below needs a database, an embedded catalogue or an AI Gateway key.
 *
 * **Why there are caps at all.** Two costs, pulling the same way:
 *
 * 1. A review queue nobody can work through is the same as no queue. Every row
 *    this job writes lands in `/admin/cues`' "Awaiting review" list and stays
 *    invisible to live search until a human reads it (`cueGate()` in
 *    `technique-search.ts`). Sixty drafts is roughly one sitting; six hundred is
 *    a list people stop opening, at which point the whole loop — misses in,
 *    better cues out — is broken in the least visible way possible.
 * 2. Every draft costs credits. Drafting is metered through `run-llm.ts`
 *    (`packages/ai/AGENTS.md`: the `embedText`/`embedQuery` exception explicitly
 *    does not extend to open-ended generation), charged to the disposable
 *    `EVAL_USER_ID` account, and a weekly job with no ceiling would drain it
 *    without anyone deciding to spend it.
 *
 * So the ceiling is expressed as *outstanding unreviewed drafts*, not as drafts
 * per run: the job slows down on its own when review falls behind and picks back
 * up when the queue is cleared, which is the behaviour a fixed per-run budget
 * can't express.
 */

/** Most techniques one run will draft for. The near-miss clusters are sorted by
 * how often people almost reached each technique, so five is "this week's worst
 * five" — and a weekly job that fixed five techniques a week would have covered
 * the whole 26-technique catalogue in under six weeks. */
export const MAX_TECHNIQUES_PER_RUN = 5;

/** Most cues one run will draft for a single technique. Deliberately below the
 * CLI's hand-authoring spread of 12: a human sitting down with `draft-cues.ts`
 * wants candidates to reject, while a reviewer looking at a queue wants a short
 * list they can actually judge one by one. */
export const MAX_CUES_PER_TECHNIQUE = 6;

/** Above this many unreviewed drafts already pending, a technique is skipped
 * entirely. Drafting more cues for a technique whose last batch nobody has read
 * spends credits to make the queue worse — and if those pending drafts were
 * good, approving them is what changes next week's misses. */
export const MAX_PENDING_PER_TECHNIQUE = 6;

/** Global ceiling on unreviewed `llm_drafted` cues. Checked before any work,
 * against the whole table rather than this run's output: the queue is shared
 * with `/admin/cues` and with every previous run, so "how much is outstanding"
 * is the only number that describes the reviewer's actual pile. */
export const MAX_OUTSTANDING_DRAFTS = 60;

/** What `planCueDrafting` reads off a `MissCluster`. Deliberately narrower than
 * the query's row type so this module can't start depending on something it
 * would need a database to obtain. */
export type MissInput = {
  techniqueId: string;
  techniqueName: string;
  techniqueSlug: string;
  /** Near-miss offers that landed closest to this technique in the window. */
  misses: number;
};

export type DraftTarget = MissInput & {
  /** How many cues to ask the model for — already the minimum of all three
   * per-technique caps and whatever is left of the global budget. */
  requested: number;
};

export type SkippedTechnique = {
  techniqueId: string;
  techniqueName: string;
  /** Machine-written prose for a human reading the log. Never parsed, never
   * branched on — same stance as `decide.ts`'s `reason`. */
  reason: string;
};

export type DraftingPlan = {
  targets: DraftTarget[];
  skipped: SkippedTechnique[];
  /** Set when the run does nothing at all, for the one reason that isn't about
   * any particular technique. Null on a run that has work to do. */
  haltedReason: string | null;
};

/**
 * Turns this week's near-miss clusters into a bounded list of drafting targets.
 *
 * Clusters arrive already sorted by miss count (`getMissClusters` orders by it),
 * and that order is preserved: the technique people almost reached most often is
 * the one worth spending the first credits on. Techniques are skipped rather
 * than reordered around, so a full per-technique queue lets the next-worst
 * cluster through instead of shrinking the run.
 *
 * The global budget is decremented by what each target is *allowed* to write,
 * not by what the model eventually returns — deliberately pessimistic, since the
 * whole point of a ceiling is that it holds before the spending happens rather
 * than being reconciled after it.
 */
export function planCueDrafting(input: {
  clusters: MissInput[];
  /** Unreviewed `llm_drafted` cues per technique id. Absent = none pending. */
  pendingByTechnique: Map<string, number>;
  /** Unreviewed `llm_drafted` cues across the whole catalogue. */
  outstandingDrafts: number;
}): DraftingPlan {
  if (input.outstandingDrafts >= MAX_OUTSTANDING_DRAFTS) {
    return {
      targets: [],
      skipped: [],
      haltedReason:
        `${input.outstandingDrafts} unreviewed drafts already outstanding, at or above the ` +
        `ceiling of ${MAX_OUTSTANDING_DRAFTS} — nothing is drafted until the review queue at ` +
        `/admin/cues comes down`,
    };
  }

  const targets: DraftTarget[] = [];
  const skipped: SkippedTechnique[] = [];
  let budget = MAX_OUTSTANDING_DRAFTS - input.outstandingDrafts;

  for (const cluster of input.clusters) {
    const { techniqueId, techniqueName } = cluster;

    if (targets.length >= MAX_TECHNIQUES_PER_RUN) {
      skipped.push({
        techniqueId,
        techniqueName,
        reason: `run is already drafting for ${MAX_TECHNIQUES_PER_RUN} techniques — next run's problem`,
      });
      continue;
    }

    const pending = input.pendingByTechnique.get(techniqueId) ?? 0;
    if (pending >= MAX_PENDING_PER_TECHNIQUE) {
      skipped.push({
        techniqueId,
        techniqueName,
        reason:
          `${pending} unreviewed draft(s) already pending for this technique — approving those ` +
          `is what changes next week's misses, not drafting more`,
      });
      continue;
    }

    const requested = Math.min(MAX_CUES_PER_TECHNIQUE, MAX_PENDING_PER_TECHNIQUE - pending, budget);
    if (requested <= 0) {
      skipped.push({
        techniqueId,
        techniqueName,
        reason: `no room left under the ceiling of ${MAX_OUTSTANDING_DRAFTS} outstanding drafts`,
      });
      continue;
    }

    targets.push({ ...cluster, requested });
    budget -= requested;
  }

  return { targets, skipped, haltedReason: null };
}

/**
 * Normalises a cue for duplicate detection only — never for storage.
 *
 * A duplicate here is a cue that would embed to the same place, and casing,
 * curly apostrophes and a trailing full stop don't move a vector anywhere
 * meaningful. `cueSeedId` (packages/db/prisma/seed/technique-cues.ts) hashes the
 * text *verbatim* for the opposite reason: there, a reworded cue must become a
 * new row so its embedding is recomputed. This is the looser comparison, and the
 * two must not be conflated — matching `cueSeedId`'s exact-text scheme here
 * would let the model re-propose "Been in bed since Thursday." against an
 * existing "been in bed since thursday" every single week.
 */
export function normalizeCueText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/^[\s"'.,!?-]+|[\s"'.,!?-]+$/g, "")
    .trim();
}

/**
 * Picks which of a technique's drafted candidates actually get written.
 *
 * Three jobs, all of which have to happen before the insert rather than being
 * left to the reviewer: drop empties, drop anything the technique already has
 * (in any kind and from any origin — a seeded cue and an admin-authored one are
 * both "already covered"), and drop repeats *within the batch*, since a model
 * asked for six variations on one theme will occasionally produce the same
 * sentence twice. The cap is applied last so it counts kept cues, not attempts.
 *
 * Preserves the model's own ordering. It groups by kind in practice, and taking
 * a prefix of that is a better mix than taking a prefix of anything this module
 * could reorder it into.
 */
export function selectCuesToWrite<T extends { text: string }>(input: {
  drafted: T[];
  /** Every cue text the technique already has, whatever its kind or origin. */
  existingTexts: string[];
  limit: number;
}): T[] {
  const seen = new Set(input.existingTexts.map(normalizeCueText));
  const kept: T[] = [];

  for (const cue of input.drafted) {
    if (kept.length >= input.limit) break;

    const text = cue.text.trim();
    const normalized = normalizeCueText(text);
    if (!normalized) continue;
    if (seen.has(normalized)) continue;

    seen.add(normalized);
    kept.push({ ...cue, text });
  }

  return kept;
}
