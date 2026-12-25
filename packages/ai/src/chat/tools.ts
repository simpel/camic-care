import "server-only";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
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
  type TechniqueSearchPolicy,
  getTechnique,
  getUnifiedSession,
  saveMoodCheckin,
  listConversationSummaries,
  saveGoal,
  deleteGoal,
  updateGoalStatus,
  getCheckinTrend,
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
} from "@repo/db/queries";
import {
  loadGoals,
  loadInsight,
  loadPastSessions,
  loadPlan,
  loadRecentCheckins,
  loadReports,
} from "./blocks";
import {
  INTAKE_TOPICS,
  INTAKE_TOPIC_SLUGS,
  isIntakeComplete,
  remainingIntakeTopics,
} from "./intake-topics";
import { INSIGHT_VIEWS } from "./openui";
import { sessionUrl, techniqueUrl, threadUrl } from "./urls";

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
 * What the assistant can do in the main chat: look things up, and save what
 * someone asked it to save.
 *
 * **No tool here draws anything.** What appears on screen is the reply itself,
 * written with the components in `./openui`; those that show someone's data
 * load it from the same functions these tools call (`./blocks`), so the model
 * and the screen cannot disagree.
 *
 * **Nothing here starts a session.** A session exists only once a person has
 * tapped a start button (`POST /api/sessions`). A model that can start one will
 * start one in the same turn it asks whether to.
 *
 * Shares its queries and consent language with the MCP connector
 * (packages/mcp/src/server.ts). The intake tools have no counterpart there on
 * purpose: getting to know someone happens in this app, next to a page where
 * they can read and correct what was recorded.
 *
 * A practice session has its own, much smaller set (`./session-tools`).
 */
export type BuildChatToolsOptions = {
  userId: string;
  /** Whether this person's intake is still open. Gates `intake_complete`
   * alone; the two saving tools stay available for good, since a fact
   * volunteered in month three deserves to land as much as one on day one. */
  intakeOpen?: boolean;
  /** The retrieval config in force, passed in so every search in one turn is
   * judged against exactly one version of it. */
  searchPolicy: TechniqueSearchPolicy;
};

export function buildChatTools({
  userId,
  intakeOpen = false,
  searchPolicy,
}: BuildChatToolsOptions): ToolSet {
  return {
    techniques_search: tool({
      description:
        "Find techniques that fit a situation. `query` matches by meaning, not by " +
        "shared words, so describe what's going on in a phrase. An empty result is " +
        "a real answer: nothing in the catalogue fits, so don't retry narrower. " +
        "Each result carries `differentiator` (when to pick it over its " +
        "neighbours), `bestForSummary`, `durationMinutes` and `alternatives`. " +
        "Read those and choose, rather than taking the top result on trust. This " +
        "shows the person nothing: put the one you pick on screen with " +
        "SessionSuggestion.",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("Keyword or client situation to match, e.g. 'rumination after conflict'"),
        area: z.string().optional().describe("Filter by area name"),
        school: z.string().optional().describe("Filter by school name"),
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
      }),
      execute: async ({ query, area, school, maxMinutes, intensity }) => {
        const queryEmbedding = query ? await embedQuery(query) : undefined;
        // `proactive: false`, always: an unprompted offer never goes through this
        // tool. The decision layer places its own card, so every search that
        // reaches here is one somebody asked for.
        const results = await searchTechniques({
          queryEmbedding,
          area,
          school,
          policy: searchPolicy,
          proactive: false,
          maxMinutes,
          intensity,
        });

        return {
          // `id` and `matchedCueId` are internal — putting them in the model's
          // context would spend tokens on identifiers it can do nothing with.
          results: results.map(({ id: _id, matchedCueId: _cue, ...r }) => ({
            ...r,
            url: techniqueUrl(r.slug),
          })),
          // No `offerId`: a search someone asked for is not an unprompted offer,
          // and counting it as one would mix "we interrupted and they took it"
          // with "they asked and took it".
        };
      },
    }),

    techniques_get: tool({
      description:
        "The full record of one technique by slug: what it is for, when not to use " +
        "it, how it differs from its neighbours. For questions about a technique. " +
        "Not for running one: that happens in a session.",
      inputSchema: z.object({
        slug: z.string().describe("Technique slug, from techniques_search"),
      }),
      execute: async ({ slug }) => {
        const technique = await getTechnique(slug);
        if (!technique) {
          return { error: `No technique found for slug "${slug}"` };
        }
        // The script stays out: with it in context the model walks someone
        // through the technique right here instead of suggesting the session.
        const { prompt: _prompt, variables: _variables, ...record } = technique;
        return { ...record, url: techniqueUrl(technique.slug) };
      },
    }),

    sessions_history: tool({
      description:
        "Their past practice sessions, saved conversations and exercises, newest " +
        "first. With `id`, one of them with its summary. `url` is where to read it " +
        "back, when it has a page.",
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
            url: sessionUrl(session),
          };
        }

        return loadPastSessions(userId, limit ?? DEFAULT_SESSIONS_LIST_LIMIT);
      },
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
          url: s.threadId
            ? threadUrl(s.threadSlug ?? s.threadId)
            : sessionUrl({ id: s.id, kind: "conversation", slug: s.slug }),
        }));
      },
    }),

    checkins_save: tool({
      description:
        "Record how the user is feeling right now as a single 1-10 rating (1 = " +
        "very low/distressed, 5-6 = okay/neutral, 10 = very good), with an optional " +
        "short note in their words. Call this when they give a rating in their " +
        "own words. One tapped on a MoodCheckin is already saved. Only save a rating the user actually gave — " +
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

    checkins_review: tool({
      description:
        "Look back at the user's mood check-ins. `view: 'trend'` (the default) " +
        "gives the average rating over a window, the direction against the " +
        "window before it ('up'/'down'/'steady', or 'new' with nothing to " +
        "compare), and a per-day series — for 'how have I been lately?', 'am I " +
        "getting better?'. `view: 'list'` gives the individual entries newest " +
        "first, with each note and its tags — for 'what did I log last week?', " +
        "'show me my check-ins'. Shows the person nothing: use MoodTrend or " +
        "RecentCheckins for that.",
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
        return view === "list"
          ? loadRecentCheckins(userId, limit)
          : getCheckinTrend(userId, windowDays);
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
          .enum(INSIGHT_VIEWS)
          .describe("Which insight to fetch: 'overview', 'themes', 'effectiveness', or 'patterns'"),
      }),
      execute: async ({ kind }) => {
        return loadInsight(userId, kind);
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
        return loadGoals(userId, limit);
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
        return loadReports(userId, limit);
      },
    }),

    billing_status: tool({
      description:
        "Check the user's current billing tier, credit balance, and subscription renewal date. " +
        "Use when the user asks about their account status, remaining credits, or plan details.",
      inputSchema: z.object({}),
      execute: async () => {
        try {
          return await loadPlan(userId);
        } catch (err) {
          console.error("[chat] failed to fetch billing status", err);
          return { error: "Could not fetch billing status right now." };
        }
      },
    }),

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
  };
}
