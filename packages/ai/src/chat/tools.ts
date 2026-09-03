import "server-only";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { Defer } from "../run-llm";
import { embedQuery } from "../technique-embedding";
import {
  DEFAULT_SESSIONS_LIST_LIMIT,
  MAX_SESSIONS_LIST_LIMIT,
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  MIN_MOOD_RATING,
  MAX_MOOD_RATING,
  MAX_GOALS_LIST_LIMIT,
  searchTechniques,
  recordTechniqueOffer,
  attachOfferQueryEmbedding,
  type TechniqueSearchPolicy,
  getTechnique,
  GENERIC_SESSION_FALLBACK_TITLE,
  MAX_GENERIC_SESSION_TITLE_LENGTH,
  MAX_SESSION_CONTEXT_LENGTH,
  listUnifiedSessions,
  getUnifiedSession,
  analyzeSessions,
  DEFAULT_ANALYSIS_WINDOW_DAYS,
  saveMoodCheckin,
  saveThreadSummary,
  listConversationSummaries,
  saveGoal,
  listGoals,
  deleteGoal,
  updateGoalStatus,
  completeSessionThread,
  appendSessionCompletionNotice,
  listRecentCheckins,
  getCheckinTrend,
  listNarrativeReports,
  DEFAULT_RECENT_CHECKINS_LIMIT,
  MAX_CHECKINS_LIST_LIMIT,
  DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
  MAX_CHECKIN_TREND_WINDOW_DAYS,
  DEFAULT_REPORTS_LIST_LIMIT,
  MAX_REPORTS_LIST_LIMIT,
  saveProfileFacts,
  saveIntakeNote,
  getCoveredIntakeTopics,
  completeIntake,
  getSubscriptionWithTier,
  listExercisesForTechnique,
  listAllExercises,
  saveExerciseSubmission,
} from "@repo/db/queries";
import { MIN_DISTRESS, MAX_DISTRESS } from "@repo/db/constants";
import { getEntitlements } from "@repo/billing";
import {
  INTAKE_TOPICS,
  INTAKE_TOPIC_SLUGS,
  isIntakeComplete,
  remainingIntakeTopics,
} from "./intake-topics";
// Imported from the module rather than @repo/ai/insights' barrel: the barrel
// also pulls in the compute pipeline, and this only ever reads the cache.
import { getCachedInsightWithMeta } from "../insights/get-insight";
import type { InsightKind } from "../insights/kinds";

const DEFAULT_APP_URL = "http://localhost:3030";

/**
 * Builds an absolute URL to a page on the web app. Mirrors
 * packages/mcp/src/site-url.ts (kept as a local, dependency-free helper
 * here rather than importing from @repo/mcp, since chat tools shouldn't
 * pull in the MCP package just for a URL formatter).
 */
function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_APP_URL;
}

function siteUrl(path: string): string {
  return `${appUrl()}${path}`;
}

function techniqueUrl(slug: string): string {
  return siteUrl(`/library/techniques/${slug}`);
}

/** Falls back to the raw id for a pre-backfill legacy row with no slug yet. */
function sessionUrl(id: string, slug?: string | null): string {
  return siteUrl(`/sessions/${slug ?? id}`);
}

function threadUrl(threadId: string, slug?: string | null): string {
  return siteUrl(`/sessions/${slug ?? threadId}`);
}

/** Canonical link for a session: both "app" and "claude" sessions resolve
 * under the same unified /sessions/{slug} route — one identity per
 * conversation across every surface. An "app" session's own `slug`
 * describes the summary row, not the live thread, so `threadSlug` (the
 * linked ChatThread's own slug) is used there instead. Mirrors @repo/mcp's
 * sessionUrlFor. */
function sessionUrlFor(session: {
  id: string;
  slug?: string | null;
  threadId: string | null;
  threadSlug?: string | null;
}): string {
  return session.threadId
    ? threadUrl(session.threadId, session.threadSlug)
    : sessionUrl(session.id, session.slug);
}

/** The main thread's own page — where a completed session hands back to. */
function mainThreadUrl(): string {
  return siteUrl("/");
}

/** The literal tuple z.enum needs, pinned to InsightKind so adding a kind to
 * @repo/ai/insights/kinds without adding it here is a type error. */
const INSIGHT_KIND_VALUES = [
  "overview",
  "themes",
  "effectiveness",
  "patterns",
] as const satisfies readonly InsightKind[];

/** The literal tuple z.enum needs for `intake_note_save`'s topic. Kept in
 * step with INTAKE_TOPICS by the assertion below rather than by eye: adding a
 * topic to the vocabulary without listing it here fails the build. */
const INTAKE_TOPIC_SLUG_VALUES = [
  "presenting",
  "history",
  "care",
  "risk",
  "context",
  "support",
  "coping",
  "goals",
] as const;

if (
  INTAKE_TOPIC_SLUG_VALUES.length !== INTAKE_TOPIC_SLUGS.length ||
  !INTAKE_TOPIC_SLUGS.every((slug) =>
    (INTAKE_TOPIC_SLUG_VALUES as readonly string[]).includes(slug),
  )
) {
  throw new Error(
    "intake topic vocabulary and the chat tool's enum have drifted — update INTAKE_TOPIC_SLUG_VALUES in tools.ts",
  );
}

/** Cap on one intake note. A few sentences per topic is the shape asked for;
 * the limit is what stops a model from pasting the whole conversation back
 * into a field that gets read on every future turn. */
const MAX_INTAKE_NOTE_LENGTH = 1200;

/**
 * The in-app chat's tool surface, mirroring packages/mcp/src/server.ts's
 * tool registrations (same zod input shapes, same delegation to
 * @repo/db/queries, same consent language) so chat behaves consistently
 * with the MCP connector. Deliberately a subset of the MCP surface —
 * sessions_analyze isn't exposed here.
 *
 * The exceptions are `present_choices` and `request_mood_rating`, which have
 * no MCP counterpart and never will: they fetch nothing, and exist purely so
 * the model can hand the app's chat UI something to render as buttons (see
 * chat-client.tsx). An external MCP client has no button row to put them in.
 * Those two are the *only* UI-only tools, and the pattern deliberately stops
 * there (#116): the read-only data tools below — `goals_list`,
 * `checkins_review`, `reports_list`, `insights_get` — are
 * rendered as inline cards straight off their own output, dispatched by tool
 * name in `chat-client.tsx`'s CHAT_CARDS map. There is no paired
 * "render_x" tool for any of them, so **the output shape of these five is a
 * UI contract as much as a model-facing one**: changing a field means
 * changing its card. There's no per-tool paid gating here either — usage is
 * enforced by credits-based billing, not by flags on individual tools.
 *
 * `threadKind` gates the surface at both ends. `session_complete` (#117) is
 * only built for a `kind: "session"` thread, so the model can never close a
 * conversation that has no end state; its output is a UI contract too — the
 * wrap-up card renders straight off it, same as the read-only cards. The
 * intake tools (`profile_save`, `intake_note_save`, `intake_complete`) are
 * the mirror image, built only for the main thread: getting to know someone
 * belongs in the ongoing conversation, not inside a focused exercise they
 * opened to practise one technique.
 *
 * The intake tools have no MCP counterpart, and that's deliberate rather
 * than an oversight in the parity @repo/mcp otherwise keeps: the intake is a
 * first-run moment of *this app's* main thread, with a page here where
 * someone can read and correct what it recorded. An external MCP client has
 * neither.
 *
 * **Nothing here starts a session.** There used to be a `sessions_start`
 * tool, and its `execute` created the thread — so a session existed the
 * moment the model decided one should, which is how someone ended up in a
 * practice session they never agreed to. Opening a session is now only ever
 * the user tapping a card (`POST /api/chat/sessions`), and the model's part
 * is `techniques_search`: its card lists the matching techniques *and* a
 * general-session option, so an offer is always something rendered for the
 * user to accept, never a write. `session_complete` stays a tool — closing
 * happens inside the session, with the user right there.
 *
 * Unlike the MCP handler (stateless, userId threaded through
 * AsyncLocalStorage), this runs inside an authenticated Next.js API route
 * that already knows the caller, so `userId` is just a closure variable.
 */
/** Which thread this turn is running against. Mirrors ChatThreadKind
 * without importing Prisma's enum — the only thing the tool set does with
 * it is decide whether the session-only tools are on the table. */
export type ChatThreadKindName = "main" | "session";

/** Maximum length of a session's wrap-up (`session_complete`'s
 * `outcomeSummary`) — a couple of sentences, not a report. */
export const MAX_OUTCOME_SUMMARY_LENGTH = 400;

export type BuildChatToolsOptions = {
  userId: string;
  /** The caller's already-resolved `Profile.id`. `executeChatTurn` resolves it
   * at the top of every turn, so an offer write here has no reason to look the
   * same row up again on the critical path of the card. */
  profileId: string;
  threadId: string;
  threadSlug: string | null;
  threadKind?: ChatThreadKindName;
  /** Whether this person's intake is still open. Gates `intake_complete`
   * alone — the two saving tools stay available for good, since a fact
   * volunteered in month three deserves to land as much as one given on
   * day one. */
  intakeOpen?: boolean;

  /** The retrieval policy in force (`SuggestionPolicy`, via @repo/ai's
   * suggestion-policy-cache). Passed in rather than read here so a tool's
   * `execute` stays free of its own configuration lookups, and so every search
   * within one turn is judged against exactly one policy version. */
  searchPolicy: TechniqueSearchPolicy;
  /** Whether this turn's search is the suggestion gate's doing rather than an
   * explicit ask (`thisTurnShouldSuggest` in execute.ts).
   *
   * This is the single most consequential flag on a search. A proactive search
   * only sees techniques marked safe to surface unprompted, which is what lets
   * the gate threshold sit low without the blast radius. Passed from the turn
   * rather than exposed as a tool argument on purpose: whether an offer was
   * solicited is a fact about the conversation, not something the model should
   * get to assert about itself. */
  proactive?: boolean;
  /** Whether this turn is a session's *opening* turn — the one the app kicks
   * off itself the moment the session sheet opens, before the user has typed
   * anything (`SESSION_KICKOFF_MESSAGE`, apps/web). It makes that turn's
   * `present_choices` card non-blocking (`optional`, see the tool below).
   *
   * Derived from the turn in `execute.ts` — no stored user message on a
   * session thread — rather than exposed as a tool argument, exactly like
   * `proactive` above and for the same reason: whether a question is the
   * session's own opening is a fact about the conversation, not something the
   * model should get to assert to unlock a card the composer doesn't lock
   * behind. */
  sessionOpening?: boolean;
  /** Techniques the re-offer cooldown holds back this turn
   * (`recentlyDeclinedTechniqueIds`, gated on
   * `SuggestionPolicy.reofferCooldownDays`).
   *
   * Derived from the turn in `execute.ts`, exactly like `proactive` and for the
   * same reason — it is only ever non-empty on a turn the gate produced, so
   * someone explicitly asking for the technique they ignored last week still
   * finds it. Empty is the normal case. */
  excludeTechniqueIds?: string[];
  /** Correlation id for the turn, stamped onto any offer recorded. */
  turnId?: string;
  /** `createdAt` of the current topic window's boundary, so an offer can be
   * attributed to the window it was made in. Commonly null — a thread on its
   * first topic has no boundary. */
  topicBoundaryAt?: Date | null;
  /** Where a tool puts work that must not sit between a search and its card —
   * Next's `after()`, threaded down from the route. Required rather than
   * optional: the only analytics write on this path that isn't deferred is the
   * one that has to return an id, and a tool set built without somewhere to put
   * the rest would quietly go back to blocking on them. */
  defer: Defer;
};

export function buildChatTools({
  userId,
  profileId,
  threadId,
  threadSlug,
  threadKind = "main",
  intakeOpen = false,
  searchPolicy,
  proactive = false,
  sessionOpening = false,
  excludeTechniqueIds = [],
  turnId,
  topicBoundaryAt = null,
  defer,
}: BuildChatToolsOptions): ToolSet {
  const tools: ToolSet = {
    techniques_search: tool({
      description:
        "Find therapy techniques by keyword, client situation, area, or school, " +
        "and offer them as something the user can start. `query` matches " +
        "semantically, not by shared words — 'keeps replaying a mistake' can " +
        "match a technique whose cues are phrased differently. An " +
        "empty result is a real answer, not a bad query: no catalogue technique " +
        "fits, so don't retry narrower — the card still offers a general " +
        "session, so an empty search is an offer, not a dead end. " +
        "Each result carries `differentiator` (when to pick it over its " +
        "neighbours), `bestForSummary`, `durationMinutes` and `alternatives` " +
        "— read those and say which one fits and why, rather than taking the " +
        "top result on trust; ranking is a starting point, not the answer. " +
        "techniques_get takes a slug for the full record. Each result has a " +
        "`url` — link the technique's name to it (markdown) when you name it.",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("Keyword or client situation to match, e.g. 'rumination after conflict'"),
        area: z.string().optional().describe("Filter by area name"),
        school: z.string().optional().describe("Filter by school name"),
        context: z
          .string()
          .max(MAX_SESSION_CONTEXT_LENGTH)
          .optional()
          .describe(
            "One or two sentences, in your own words, on what's going on and why practice " +
              "would help — drawn from the conversation so far. Carried into whichever session " +
              "the user picks from this card as its opening line, so the exercise starts from " +
              "what's known instead of asking again. Pass it whenever the conversation has " +
              "established anything at all.",
          ),
        sessionTitle: z
          .string()
          .max(MAX_GENERIC_SESSION_TITLE_LENGTH)
          .optional()
          .describe(
            "Short descriptive title for this card's general-session option, e.g. 'Sleep " +
              "grounding practice'. Used only if the user picks that option over a listed " +
              "technique, so name what they'd be practising rather than the search terms.",
          ),
        maxMinutes: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(
            "Only return techniques that fit in this many minutes. Pass it when the user has " +
              "said how much time they have ('five minutes before a meeting'). Don't guess a " +
              "limit they didn't state — it excludes results.",
          ),
        intensity: z
          .number()
          .int()
          .min(0)
          .max(10)
          .optional()
          .describe(
            "Your read of how intense their distress is right now, 0-10, if the conversation " +
              "supports one. Nudges ordering toward techniques designed for that range; it " +
              "never excludes anything, so a rough estimate is useful and a wrong one is cheap.",
          ),
        includeAllTiers: z
          .boolean()
          .optional()
          .describe(
            "Set true ONLY when the user has explicitly named or asked for a specific kind of " +
              "work (e.g. they ask about writing about a trauma, or about OCD rituals). Some " +
              "techniques are deliberately excluded from unprompted suggestions because " +
              "arriving uninvited would do harm; this includes them. Never set it to widen a " +
              "search that came back empty.",
          ),
      }),
      execute: async ({
        query,
        area,
        school,
        context,
        sessionTitle,
        maxMinutes,
        intensity,
        includeAllTiers,
      }) => {
        const queryEmbedding = query ? await embedQuery(query) : undefined;
        const results = await searchTechniques({
          queryEmbedding,
          area,
          school,
          policy: searchPolicy,
          proactive,
          includeAllTiers,
          maxMinutes,
          intensity,
          // Belt and braces on top of `execute.ts` only ever filling this in
          // for a proactive turn: the cooldown must never narrow a search
          // someone asked for by name, and stating that here means it holds
          // however the flag is passed in.
          excludeTechniqueIds: proactive ? excludeTechniqueIds : undefined,
        });

        // The offer is recorded here, in the tool's own execute, rather than
        // from the turn's onFinish. Two reasons: this is the only place that
        // has the ranked candidates and their winning cue ids, and recording
        // here means the row exists even if the turn later fails — it just
        // stays `pending` until the retention sweep marks it `ignored`. Losing
        // the odd offer to a failed turn would bias every conversion rate
        // computed over this table. Best-effort inside, so a logging failure
        // never costs the person their reply.
        //
        // One awaited round-trip, where this used to be three. The card can't
        // be drawn without `offerId` — it posts it back to resolve the offer —
        // and there is no way to mint a matching `cuid()` before the insert, so
        // the create stays inline; `profileId` arrives already resolved, and
        // the query vector is attached below, off the critical path.
        const offerId = await recordTechniqueOffer({
          profileId,
          threadId,
          turnId,
          topicBoundaryAt,
          proactive,
          // `includeAllTiers` is recorded so a model over-using it to reach
          // gated techniques is auditable rather than invisible.
          filters: { maxMinutes, intensity, includeAllTiers, area, school },
          candidates: results.map((r) => ({
            techniqueId: r.id,
            score: r.score,
            matchedCueId: r.matchedCueId,
          })),
        });

        // Deferred, because nothing in the tool result depends on it: the
        // vector is what makes near-misses clusterable weeks later, not
        // anything the card or the model reads now. Same posture as every other
        // analytics write on this path — `SuggestionGateEvent`, the crisis
        // event, the assistant reply itself.
        if (offerId && queryEmbedding) {
          const embedding = queryEmbedding;
          defer(() => attachOfferQueryEmbedding(offerId, embedding));
        }

        return {
          // `id` and `matchedCueId` are internal — the offer row already holds
          // them, and putting them in the model's context would spend tokens on
          // identifiers it can do nothing with.
          results: results.map(({ id: _id, matchedCueId: _cue, ...r }) => ({
            ...r,
            url: techniqueUrl(r.slug),
          })),
          // Carried on the card and posted back with whichever option the user
          // taps (`POST /api/chat/sessions`), technique or generic alike: a
          // session thread opens with none of this conversation's history, so
          // this sentence is the only thing that crosses over.
          sessionContext: context?.trim() || null,
          // The card's own general-session option, always present whether or
          // not anything matched. Tapping it is the only way a generic session
          // is ever created, so this title is the model's one chance to name
          // what that session is for.
          generic: { title: sessionTitle?.trim() || GENERIC_SESSION_FALLBACK_TITLE },
          // Posted back with the tap so the offer can be resolved to what the
          // person actually did with it. Null when the offer write failed,
          // which the sessions route treats as "nothing to resolve".
          offerId,
        };
      },
    }),

    techniques_get: tool({
      description:
        "Fetch the full technique record by slug: prompt template, fillable " +
        "variables, indications/contraindications, differentiator, and example " +
        "phrasings. Call " +
        "techniques_search first to find the slug. Includes a `url` to the " +
        "technique's page on the website — link to it when you name the technique.",
      inputSchema: z.object({
        slug: z.string().describe("Technique slug, from techniques_search"),
        context: z
          .string()
          .max(MAX_SESSION_CONTEXT_LENGTH)
          .optional()
          .describe(
            "Same as techniques_search's `context`: one or two sentences on what's going on, " +
              "carried into the session if the user starts this technique from this card.",
          ),
      }),
      execute: async ({ slug, context }) => {
        const technique = await getTechnique(slug);
        if (!technique) {
          return { error: `No technique found for slug "${slug}"` };
        }
        return {
          ...technique,
          url: techniqueUrl(technique.slug),
          sessionContext: context?.trim() || null,
        };
      },
    }),

    sessions_history: tool({
      description:
        "The user's past sessions, across both surfaces — saved Claude " +
        "conversations and in-app technique sessions. Without `id`, lists them " +
        "newest first (id, title, status, technique, last active) for browsing: " +
        "'what have we talked about?'. With `id`, returns that one session's full " +
        "summary. Every entry carries a `url` — link the title to it (markdown " +
        "link) when you refer back to it. An in-progress session has no summary " +
        "yet; `status` says which.",
      inputSchema: z.object({
        id: z
          .string()
          .min(1)
          .optional()
          .describe("One session's id, from a previous listing. Omit to list."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_SESSIONS_LIST_LIMIT)
          .optional()
          .describe(
            `Listing only: how many (default ${DEFAULT_SESSIONS_LIST_LIMIT}, max ${MAX_SESSIONS_LIST_LIMIT})`,
          ),
      }),
      execute: async ({ id, limit }) => {
        if (id) {
          const result = await getUnifiedSession(userId, id);
          if (result.status === "not_found") {
            return { error: `No session found for id "${id}".` };
          }
          const { session } = result;
          return {
            id: session.id,
            title: session.title,
            summary: session.outcomeSummary ?? "This session is still in progress; no summary yet.",
            createdAt: session.date.toISOString(),
            status: session.status,
            technique: session.technique,
            url: sessionUrl(session.id, session.slug),
          };
        }

        const sessions = await listUnifiedSessions(userId, limit);
        return sessions.map((s) => ({
          id: s.id,
          title: s.title,
          createdAt: s.date.toISOString(),
          status: s.status,
          technique: s.technique,
          url: sessionUrl(s.id, s.slug),
        }));
      },
    }),

    sessions_analyze: tool({
      description:
        "Pattern-level view over a window: sessions saved, techniques used, " +
        "usage broken down by therapeutic school (CBT/DBT/ACT), the trend " +
        "against the prior equal window, and average mood check-in for both " +
        "windows — so \"using techniques more\" and \"actually feeling better\" " +
        "stay separable. For 'what patterns do you see?', 'how am I doing " +
        "overall?', instead of reading many sessions one by one. The school " +
        "breakdown counts techniques used, not what summaries say — freeform " +
        "text isn't classified by school, so don't present it as if it were.",
      inputSchema: z.object({
        windowDays: z
          .number()
          .int()
          .min(1)
          .max(365)
          .optional()
          .describe(
            `Size of the analysis window in days (default ${DEFAULT_ANALYSIS_WINDOW_DAYS})`,
          ),
      }),
      execute: async ({ windowDays }) => {
        const analysis = await analyzeSessions(userId, windowDays);
        return { ...analysis, url: mainThreadUrl() };
      },
    }),

    checkins_save: tool({
      description:
        "Record how the user is feeling right now as a single 1-10 rating (1 = " +
        "very low/distressed, 5-6 = okay/neutral, 10 = very good), with an optional " +
        "short note in their words. Call this when you've asked something like " +
        "'how are you feeling right now, 1 to 10?' and the user answers, or " +
        "whenever they spontaneously report their current mood. This is a " +
        "lightweight outcome signal tracked over time, so prefer capturing it in " +
        "the moment over batching. Only save a rating the user actually gave — " +
        "don't infer or invent one.",
      inputSchema: z.object({
        rating: z
          .number()
          .int()
          .min(MIN_MOOD_RATING)
          .max(MAX_MOOD_RATING)
          .describe("How the user feels right now, 1-10 (1 very low, 5-6 neutral, 10 very good)"),
        note: z
          .string()
          .max(500)
          .optional()
          .describe("Optional short note in the user's own words, if they gave one"),
        tags: z
          .string()
          .max(24)
          .array()
          .max(4)
          .optional()
          .describe(
            "Optional 2-3 short free-form tags for what may have contributed, if the user mentions them naturally — don't force a checklist. Reuse the person's own words; these are matched against the tags they use in the app, so 'work' and 'work stress' should not both be invented for the same thing",
          ),
      }),
      execute: async ({ rating, note, tags }) => {
        const saved = await saveMoodCheckin(userId, { rating, note, tags, source: "app" });
        return { ...saved, createdAt: saved.createdAt.toISOString() };
      },
    }),

    goals_list: tool({
      description:
        "List this user's saved goals, most recent first — label, status " +
        "('mentioned'/'progressing'/'achieved'), and when each was first and " +
        "last mentioned. For 'what goals have I set?', 'how am I doing on my " +
        "goals?'. Also how you get a goal's id before changing it.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_GOALS_LIST_LIMIT)
          .optional()
          .describe(`Max goals to return (default 20, max ${MAX_GOALS_LIST_LIMIT})`),
      }),
      execute: async ({ limit }) => {
        const goals = await listGoals(userId, limit);
        return {
          paid: true as const,
          goals: goals.map((g) => ({
            ...g,
            firstMentioned: g.firstMentioned.toISOString(),
            lastMentioned: g.lastMentioned.toISOString(),
            createdAt: g.createdAt.toISOString(),
          })),
        };
      },
    }),

    goals_manage: tool({
      description:
        "Create, re-status, or remove a goal. Offer first — never change one " +
        "silently, and only ever act on a goal the user actually stated, never " +
        "one you inferred from tone. `save` takes `label`, the goal in their own " +
        "words ('get back to running'), with `status` defaulting to 'mentioned'. " +
        "`set_status` takes `id` plus 'progressing' (movement), 'achieved', or " +
        "'mentioned' (not started). `delete` takes `id`, and only when they asked " +
        "to drop it. Call goals_list for an id you don't have, and confirm which " +
        "goal if it's ambiguous.",
      inputSchema: z.object({
        action: z
          .enum(["save", "set_status", "delete"])
          .describe("What to do: create it, change its status, or remove it"),
        label: z
          .string()
          .min(1)
          .optional()
          .describe("save only: the goal in the user's own words, short"),
        id: z
          .string()
          .min(1)
          .optional()
          .describe("set_status/delete only: the goal's id, from goals_list"),
        status: z
          .enum(["mentioned", "progressing", "achieved"])
          .optional()
          .describe("How far along the goal is"),
      }),
      execute: async ({ action, label, id, status }) => {
        if (action === "save") {
          if (!label) return { error: "A goal needs a label to save." };
          // A chat-tool call is inherently the assistant offering to save
          // something surfaced in conversation, so source is always
          // "extracted" here (never "manual", the direct-entry path).
          const saved = await saveGoal(userId, { label, status, source: "extracted" });
          return {
            ...saved,
            firstMentioned: saved.firstMentioned.toISOString(),
            lastMentioned: saved.lastMentioned.toISOString(),
            createdAt: saved.createdAt.toISOString(),
          };
        }

        if (!id) return { error: `${action} needs the goal's id — call goals_list first.` };

        if (action === "delete") {
          const deleted = await deleteGoal(userId, id);
          return { id, deleted };
        }

        if (!status) return { error: "set_status needs a status." };
        const updated = await updateGoalStatus(userId, id, status);
        if (!updated) return { error: "Goal not found." };
        return {
          ...updated,
          firstMentioned: updated.firstMentioned.toISOString(),
          lastMentioned: updated.lastMentioned.toISOString(),
          createdAt: updated.createdAt.toISOString(),
        };
      },
    }),

    checkins_review: tool({
      description:
        "Look back at the user's mood check-ins. `view: 'trend'` (the default) " +
        "gives the average rating over a window, the direction against the " +
        "window before it ('up'/'down'/'steady', or 'new' with nothing to " +
        "compare), and a per-day series — for 'how have I been lately?', 'am I " +
        "getting better?'. `view: 'list'` gives the individual entries newest " +
        "first, with each note and its tags — for 'what did I log last week?', " +
        "'show me my check-ins'. Both render as a card, so speak to what it " +
        "shows rather than reading the numbers back.",
      inputSchema: z.object({
        view: z
          .enum(["trend", "list"])
          .optional()
          .describe("'trend' (default) for the shape of it, 'list' for the individual entries"),
        windowDays: z
          .number()
          .int()
          .min(1)
          .max(MAX_CHECKIN_TREND_WINDOW_DAYS)
          .optional()
          .describe(
            `Trend only: days back to look (default ${DEFAULT_CHECKIN_TREND_WINDOW_DAYS}, max ${MAX_CHECKIN_TREND_WINDOW_DAYS})`,
          ),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_CHECKINS_LIST_LIMIT)
          .optional()
          .describe(
            `List only: how many entries (default ${DEFAULT_RECENT_CHECKINS_LIMIT}, max ${MAX_CHECKINS_LIST_LIMIT})`,
          ),
      }),
      execute: async ({ view, windowDays, limit }) => {
        if (view === "list") {
          const checkins = await listRecentCheckins(userId, limit);
          return {
            checkins: checkins.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
          };
        }
        return await getCheckinTrend(userId, windowDays);
      },
    }),

    reports_list: tool({
      description:
        "List the progress reports already generated and emailed to this user, " +
        "newest period first — cadence, the period each covers, and its subject " +
        "line. Call this when the user asks about their reports or what the last " +
        "one said. **Read-only**: this never generates a report, so if the list " +
        "is empty, say so plainly (their first one arrives on the normal " +
        "schedule) rather than offering to make one now.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_REPORTS_LIST_LIMIT)
          .optional()
          .describe(
            `Max number of reports to return (default ${DEFAULT_REPORTS_LIST_LIMIT}, max ${MAX_REPORTS_LIST_LIMIT})`,
          ),
      }),
      execute: async ({ limit }) => {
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
      },
    }),

    insights_get: tool({
      description:
        "Fetch one of the user's computed insights: 'overview' (synthesized " +
        "1-sentence lay of the land answering 'How am I doing?' plus root drivers " +
        "answering 'Why am I like this?'), 'themes' (recurring topics and trajectory), " +
        "'effectiveness' (technique mood impact), or 'patterns' (weekday/trigger patterns). " +
        "Prefer 'overview' when the user asks how they are doing overall. One kind per call.",
      inputSchema: z.object({
        kind: z
          .enum(INSIGHT_KIND_VALUES)
          .describe("Which insight to fetch: 'overview', 'themes', 'effectiveness', or 'patterns'"),
      }),
      execute: async ({ kind }) => {
        // Cache-only read — never computes. Freshness comes from the daily
        // insights-refresh cron, not from this call.
        const result = await getCachedInsightWithMeta(userId, kind);
        if (!result) {
          return { kind, empty: true as const };
        }
        return {
          kind,
          empty: false as const,
          payload: result.payload,
          computedAt: result.computedAt.toISOString(),
          stale: result.stale,
        };
      },
    }),

    save_conversation_summary: tool({
      description:
        "Save a recap of this conversation so a future thread can recall it via " +
        "recall_conversation_summaries. Call it when asked to save, remember, or " +
        "summarize, or unprompted near the end of a substantive conversation. " +
        "`summary`: a few sentences, third person, past tense, on what was " +
        "discussed and where the user's thinking ended up. `title`: a short " +
        "label, under ~8 words. The result has a `url` — mention it ('saved, you " +
        "can revisit it here') so they can find it later.",
      inputSchema: z.object({
        title: z.string().min(1).describe("Short label for this conversation"),
        summary: z.string().min(1).describe("A few sentences summarizing what was discussed"),
      }),
      execute: async ({ title, summary }) => {
        // Upsert keyed by this thread so the model's save and the
        // background summarizer converge on one row — the conversation is
        // represented once (as its thread), never duplicated. The link
        // points back to the thread, the canonical page for this chat.
        const saved = await saveThreadSummary(userId, threadId, { title, summary });
        return {
          ...saved,
          createdAt: saved.createdAt.toISOString(),
          url: threadUrl(threadId, threadSlug),
        };
      },
    }),

    present_choices: tool({
      description:
        "Offer 2-4 concrete next steps as buttons — the main way to end a turn " +
        "when the next move is the user picking from named things. `question` " +
        "carries your entire reply for the turn; labels are the thing that will " +
        "happen ('Draft a message to Anna', 'Try box breathing'). Not for " +
        "open-ended questions, and not for a mood rating — that's " +
        "request_mood_rating. At most once, last in the reply.",
      inputSchema: z.object({
        question: z
          .string()
          .min(1)
          .max(160)
          .optional()
          .describe(
            "Optional one-line lead-in shown above the buttons, in your own voice (e.g. " +
              "'You're feeling steady today — brief or focused?'). Defaults to a neutral prompt.",
          ),
        options: z
          .array(z.string().min(1).max(40))
          .min(2)
          .max(4)
          .describe("2-4 short, concrete option labels (a few words each) for the buttons"),
      }),
      // `optional` is the turn's own fact, never the model's claim (see
      // `sessionOpening`): a session's opening card is an invitation with the
      // composer left open, so it neither locks the composer nor draws the
      // opt-out row that exists to release that lock (PresentChoicesCard).
      // Every other card is a real question and keeps the lock.
      execute: async ({ question, options }) => ({
        question: question ?? null,
        options,
        optional: sessionOpening,
      }),
    }),

    request_mood_rating: tool({
      description:
        "Render the 1-10 mood scale as buttons (1 = very low, 5-6 = okay, 10 = " +
        "very good) instead of typing the question yourself. The rating arrives " +
        "as the user's next turn; save it with checkins_save. `question` carries " +
        "your whole reply for the turn. At most once, last in the reply, and only " +
        "when you actually want a rating — not as a reflex.",
      inputSchema: z.object({
        question: z
          .string()
          .min(1)
          .max(120)
          .optional()
          .describe(
            "Optional one-line prompt shown above the buttons, in your own voice (e.g. 'Where are you at right now?'). Defaults to a neutral prompt.",
          ),
      }),
      // Nothing to fetch — the tool exists so the UI can render the scale.
      // Echoing the input back is what puts it in the persisted message parts
      // (and so on the rendered turn) rather than only in the model's context.
      execute: async ({ question }) => ({
        question: question ?? null,
        min: MIN_MOOD_RATING,
        max: MAX_MOOD_RATING,
      }),
    }),

    recall_conversation_summaries: tool({
      description:
        "Fetch summaries of this user's past conversations, most recent first, so " +
        "you can pick up the thread instead of starting cold, e.g. 'We discussed X " +
        "a couple of weeks ago, and your thoughts were focused on Y.' An empty " +
        "result means there's no prior history yet, which is normal for a new " +
        "user — in that case proceed normally without mentioning the check. Each " +
        "entry includes a `url` to that session on the website — link the title to " +
        "it (markdown link) when you refer back to it.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_SUMMARY_LIMIT)
          .optional()
          .describe(
            `Max number of summaries to return, most recent first (default ${DEFAULT_SUMMARY_LIMIT})`,
          ),
      }),
      execute: async ({ limit }) => {
        const summaries = await listConversationSummaries(userId, limit);
        return summaries.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          url: sessionUrlFor(s),
        }));
      },
    }),

    billing_status: tool({
      description:
        "Check the user's current billing tier, credit balance, and subscription renewal date. " +
        "Use when the user asks about their account status, remaining credits, or plan details.",
      inputSchema: z.object({}),
      execute: async () => {
        try {
          const [entitlements, subscription] = await Promise.all([
            getEntitlements(userId),
            getSubscriptionWithTier(userId),
          ]);

          return {
            tierName: subscription?.tier.name ?? "Free",
            hasSubscription: !!subscription,
            creditsBalance: entitlements.creditsBalance,
            tierCredits: subscription?.tier.credits ?? 0,
            periodEnd: entitlements.periodEnd,
            cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
            status: entitlements.status,
            url: siteUrl("/account/billing"),
          };
        } catch (err) {
          console.error("[chat] failed to fetch billing status", err);
          return { error: "Could not fetch billing status right now." };
        }
      },
    }),
  };

  // Session-only (#117). Offering session_complete inside the main thread
  // would let the model "complete" a conversation that has no end state, so
  // the tool simply isn't on the table there.
  if (threadKind !== "session") {
    Object.assign(tools, {
      profile_save: tool({
        description:
          "Record a plain fact the user just stated: what they're called, their " +
          "age, pronouns, what they do. Call it in the same turn they say one — " +
          "these carry into every future conversation, so an unsaved fact is one " +
          "you'll ask for twice. Pass only fields they actually stated; never " +
          "infer age, pronouns, or occupation from how someone writes or what " +
          "they talk about. `birthYear` is a four-digit year, not an age — " +
          "subtract from the current year if they gave an age. Not intake-only: " +
          "call it whenever one of these comes up or is corrected.",
        inputSchema: z.object({
          name: z
            .string()
            .min(1)
            .max(100)
            .optional()
            .describe("What the user wants to be called"),
          birthYear: z
            .number()
            .int()
            .optional()
            .describe("Four-digit year of birth, e.g. 1991 — never an age"),
          pronouns: z
            .string()
            .max(40)
            .optional()
            .describe("The user's pronouns, in their own words, e.g. 'she/her'"),
          occupation: z
            .string()
            .max(120)
            .optional()
            .describe("What the user does — job, studies, caring, retired, looking"),
        }),
        execute: async (facts) => {
          try {
            await saveProfileFacts(userId, facts);
            return { saved: Object.keys(facts) };
          } catch (err) {
            console.error("[chat] failed to save profile facts", err);
            return { error: "Could not save that just now." };
          }
        },
      }),

      intake_note_save: tool({
        description:
          "Record what the user said about one topic of their history, so it " +
          "prefaces future conversations instead of being re-asked. Topics: " +
          INTAKE_TOPICS.map((t) => `'${t.slug}' (${t.hint})`).join("; ") +
          ". Call it right after they answer, never batched at the end — a visit " +
          "that stops halfway should keep what was said in it. `content`: a few " +
          "plain sentences in your own words, close to theirs, holding what they " +
          "said and no conclusion they didn't draw — no diagnosis, no severity " +
          "judgment, no guess at a cause. Saving a topic replaces it, so pass the " +
          "fuller picture when they add to one later, not just the new part.",
        inputSchema: z.object({
          topic: z
            .enum(INTAKE_TOPIC_SLUG_VALUES)
            .describe("Which topic this is about"),
          content: z
            .string()
            .min(1)
            .max(MAX_INTAKE_NOTE_LENGTH)
            .describe("A few plain sentences of what the user said about this topic"),
        }),
        execute: async ({ topic, content }) => {
          try {
            await saveIntakeNote(userId, { topic, content, source: "model" });
            const covered = await getCoveredIntakeTopics(userId);
            return {
              saved: topic,
              remaining: remainingIntakeTopics(covered).map((t) => t.slug),
              readyToComplete: isIntakeComplete(covered),
            };
          } catch (err) {
            console.error("[chat] failed to save intake note", err);
            return { error: "Could not save that just now." };
          }
        },
      }),

      ...(intakeOpen
        ? {
            intake_complete: tool({
              description:
                "Mark the getting-to-know-you part as done, once you have a real " +
                "answer saved for each of the topics that matter most — what " +
                "brought them here, their history with it, safety, and what " +
                "they're hoping for. Call it quietly as part of an ordinary reply: " +
                "don't announce it, don't thank them for completing anything, and " +
                "don't mark the moment. Nothing about the conversation changes " +
                "afterwards; it just means you stop working through the topics. " +
                "If a required topic is still empty, this returns an error " +
                "instead — keep talking, and come back to it when it fits.",
              inputSchema: z.object({}),
              execute: async () => {
                try {
                  const covered = await getCoveredIntakeTopics(userId);
                  if (!isIntakeComplete(covered)) {
                    return {
                      error: "Not everything essential has been covered yet.",
                      remaining: remainingIntakeTopics(covered).map((t) => t.slug),
                    };
                  }
                  await completeIntake(userId);
                  return { complete: true };
                } catch (err) {
                  console.error("[chat] failed to complete intake", err);
                  return { error: "Could not do that just now." };
                }
              },
            }),
          }
        : {}),

      exercises_list: tool({
        description:
          "List interactive therapeutic exercises available for a technique or in the catalog " +
          "(e.g. 'thought-record-matrix', 'grounding-54321-board', 'breathing-pacer', 'suds-distress-thermometer').",
        inputSchema: z.object({
          techniqueIdOrSlug: z
            .string()
            .optional()
            .describe("Optional technique ID or slug to filter exercises by"),
        }),
        execute: async ({ techniqueIdOrSlug }) => {
          try {
            const exercises = techniqueIdOrSlug
              ? await listExercisesForTechnique(techniqueIdOrSlug)
              : await listAllExercises();
            return { exercises };
          } catch (err) {
            console.error("[chat] failed to list exercises", err);
            return { error: "Could not list exercises just now." };
          }
        },
      }),

      exercise_present: tool({
        description:
          "Present an interactive exercise widget directly in the chat UI for the user to complete. " +
          "Pass `exerciseSlug` (e.g. 'thought-record-matrix', 'grounding-54321-board', 'breathing-pacer', 'suds-distress-thermometer'), " +
          "optional `instructions` for guidance, and optional `initialData` object to pre-fill state based on current conversation.",
        inputSchema: z.object({
          exerciseSlug: z
            .string()
            .describe("Slug of the exercise to present"),
          instructions: z
            .string()
            .optional()
            .describe("Optional customized guidance or instructions for the user"),
          initialData: z
            .record(z.string(), z.unknown())
            .optional()
            .describe("Optional key-value object to prefill exercise fields from conversation context"),
        }),
        execute: async ({ exerciseSlug, instructions, initialData }) => {
          return {
            exerciseSlug,
            instructions: instructions ?? null,
            initialData: initialData ?? null,
            threadId: threadId ?? null,
          };
        },
      }),

      exercise_save: tool({
        description:
          "Save the user's completed exercise submission data, summary, and distress drop. " +
          "Automatically called when a user completes an interactive exercise card in chat.",
        inputSchema: z.object({
          exerciseSlug: z
            .string()
            .describe("Slug of the exercise completed"),
          data: z
            .record(z.string(), z.unknown())
            .describe("JSON payload containing user input / completed fields"),
          summary: z
            .string()
            .optional()
            .describe("Brief summary of what was completed (e.g. balanced thought or key insight)"),
          distressDrop: z
            .number()
            .optional()
            .describe("Net drop in distress level (e.g., pre-SUDs minus post-SUDs)"),
        }),
        execute: async ({ exerciseSlug, data, summary, distressDrop }) => {
          try {
            const submission = await saveExerciseSubmission({
              userId,
              exerciseSlug,
              threadId: threadId ?? null,
              data: data as unknown as Parameters<typeof saveExerciseSubmission>[0]["data"],
              summary: summary ?? null,
              distressDrop: distressDrop ?? null,
            });
            return {
              saved: true,
              submissionId: submission.id,
              exerciseSlug,
              summary: submission.summary,
              distressDrop: submission.distressDrop,
            };
          } catch (err) {
            console.error("[chat] failed to save exercise submission", err);
            return { error: "Could not save exercise submission just now." };
          }
        },
      }),
    });
    return tools;
  }

  // Session threads are strictly confined (#114/#117): they get ONLY
  // session_complete (to close) and present_choices (for button options).
  // All check-ins, goals, insights, billing, historical summaries, and
  // technique searches are stripped to keep the session single-focused.
  return {
    present_choices: tools.present_choices!,
    exercise_present: tools.exercise_present!,
    exercise_save: tools.exercise_save!,

    // Session-only, and deliberately not `request_mood_rating` (which this
    // thread doesn't get at all). A mood check-in asks how things have been and
    // belongs to the person's own timeline; this asks how bad one specific
    // thing feels right now, twice, so the pair can be subtracted. Feeding
    // these into the check-in series would drag the mood trend down precisely
    // on the days someone practises — see docs/decisions/checkin-vs-session.md
    // and the PracticeRating model comment.
    //
    // Like `present_choices` and `request_mood_rating`, this writes nothing:
    // it renders the scale. The tapped number is posted straight to
    // /api/practice-ratings by the client, so the reading is recorded whether
    // or not the model does anything sensible afterwards — the same reason the
    // offer card posts its own dismissal rather than asking the model to
    // record one.
    distress_rating: tool({
      description:
        "Show the 0-10 distress scale, once at the very start of the session " +
        "and once at the end, before session_complete. `pre` asks how bad it " +
        "feels right now, as the baseline; `post` asks the same question again " +
        "so the two can be compared. Ask it plainly in `question` and then stop " +
        "— the buttons are the answer, so don't also ask in prose, and don't " +
        "explain that you're measuring anything. Never anywhere but those two " +
        "moments, and never twice in one turn.",
      inputSchema: z.object({
        phase: z
          .enum(["pre", "post"])
          .describe(
            "`pre` at the session's start, before any exercise; `post` at the end, before closing",
          ),
        question: z
          .string()
          .min(1)
          .max(120)
          .optional()
          .describe(
            "The question shown above the buttons, in your own voice (e.g. 'Before we start — " +
              "how bad does it feel right now?'). Defaults to a neutral prompt.",
          ),
      }),
      execute: async ({ phase, question }) => ({
        phase,
        question: question ?? null,
        min: MIN_DISTRESS,
        max: MAX_DISTRESS,
        threadId,
      }),
    }),

    session_complete: tool({
      description:
        "Close this session once its exercise has run its course, or the user " +
        "says they're done — judged from the technique's own instructions and " +
        "completion criteria, never from turn count. `outcomeSummary` is the " +
        "wrap-up the user sees and what's recorded: two or three sentences in " +
        "your own voice on what they worked on and what came of it, never a " +
        "heading, a list, or a promise about what's next. Call it once, last in " +
        "your reply — the UI shows the wrap-up and hands them back to the main " +
        "thread, so don't also say goodbye in prose. Never to pause: a session " +
        "left mid-way stays in progress and can be resumed.",
      inputSchema: z.object({
        outcomeSummary: z
          .string()
          .min(1)
          .max(MAX_OUTCOME_SUMMARY_LENGTH)
          .describe(
            "Two or three plain sentences on what the user worked on in this session and what came of it, in your own voice",
          ),
      }),
      execute: async ({ outcomeSummary }) => {
        try {
          const completed = await completeSessionThread(userId, {
            threadId,
            outcomeSummary,
          });
          const url = threadUrl(completed.id, completed.slug);
          // Only on the call that actually closed it (#124) — a second
          // session_complete on an already-completed thread would otherwise
          // drop a duplicate pointer in the main thread.
          if (completed.justCompleted) {
            try {
              await appendSessionCompletionNotice(userId, {
                sessionThreadId: threadId,
                techniqueName: completed.techniqueName,
                outcomeSummary: completed.outcomeSummary,
                url,
              });
            } catch (err) {
              console.error("[chat] failed to notify main thread of session completion", err);
            }
          }
          return {
            techniqueName: completed.techniqueName,
            title: completed.title,
            outcomeSummary: completed.outcomeSummary,
            url,
            mainThreadUrl: mainThreadUrl(),
          };
        } catch (err) {
          console.error("[chat] failed to complete session thread", err);
          return { error: "Could not close this session right now." };
        }
      },
    }),
  };
}

export type ChatTools = ReturnType<typeof buildChatTools>;
