import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { UIMessage } from "ai";
import type { EffectivenessInsight, PatternsInsight, ThemesInsight } from "@repo/ai/insights";
import { BillingStatusCard } from "./billing-status-card";
import { ChatCard } from "./chat-card";
import { ChatCardGroup } from "./chat-card-group";
import { CheckinsListCard } from "./checkins-list-card";
import { GoalsCard } from "./goals-card";
import { InsightsCard } from "./insights-card";
import { CHOICE_OPT_OUT_LABEL, PresentChoicesCard } from "./present-choices-card";
import { ReportsListCard } from "./reports-list-card";
import { SessionCompleteCard } from "./session-complete-card";
import { TechniqueCard } from "./technique-card";
import { ToolActivity } from "./tool-activity";

type ToolPart = UIMessage["parts"][number];

/** Builds a mock tool-call part in the shape `readToolOutput` (./chat-card.tsx)
 * expects — `state`/`output` are all it reads off a part, so this is enough
 * to drive every card without a real `useChat` stream behind it. */
function toolPart(
	type: string,
	output: unknown,
	state: "output-available" | "output-error" | "input-streaming" = "output-available",
	input?: unknown
): ToolPart {
	return { type, state, output, input } as unknown as ToolPart;
}

/** Same idea for `ToolActivity`, which needs more of the part than the cards
 * do: it reads `input` as well as `output` (so a call can describe itself
 * while still in flight) and `errorText` (which is all a failed call leaves
 * behind — there's no `output` on that path; see execute.ts's
 * `buildAssistantParts`). */
function activityPart(
	type: string,
	fields: { input?: unknown; output?: unknown; errorText?: string },
	state: "output-available" | "output-error" | "input-available" | "input-streaming" = "output-available"
): ToolPart {
	return { type, state, ...fields } as unknown as ToolPart;
}

const goalsOutput = {
	goals: [
		{ id: "g1", label: "Sleep 7+ hours on weeknights", status: "progressing", lastMentioned: "2026-07-30" },
		{ id: "g2", label: "Journal after work", status: "mentioned", lastMentioned: "2026-07-18" },
		{ id: "g3", label: "Walk at lunch", status: "achieved", lastMentioned: "2026-06-02" },
	],
};

const checkinsListOutput = {
	checkins: [
		{ id: "c1", rating: 7, note: "Good day, felt productive.", tags: ["work", "energised"], createdAt: "2026-08-01" },
		{ id: "c2", rating: 4, note: "Rough night, slept badly.", tags: ["sleep_troubles"], createdAt: "2026-07-31" },
		{ id: "c3", rating: 6, note: null, tags: [], createdAt: "2026-07-30" },
	],
};

const checkinsTrendOutput = {
	windowDays: 90,
	checkinCount: 24,
	averageRating: 6.4,
	delta: 0.8,
	trend: "up" as const,
	points: Array.from({ length: 12 }, (_, i) => ({
		date: `2026-0${(i % 9) + 1}-15`,
		avgRating: 5 + Math.sin(i / 2) * 2,
		checkinCount: 2,
	})),
};

const reportsListOutput = {
	reports: [
		{
			id: "r1",
			cadence: "weekly",
			periodStart: "2026-07-21",
			periodEnd: "2026-07-27",
			subject: "Steady week, sleep improving",
			sentAt: "2026-07-28",
		},
		{
			id: "r2",
			cadence: "weekly",
			periodStart: "2026-07-14",
			periodEnd: "2026-07-20",
			subject: null,
			sentAt: null,
		},
	],
};

const themesOutput: ThemesInsight = {
	themes: [
		{
			label: "Work stress easing",
			description: "Mentions of work pressure have dropped since early July.",
			sessionCount: 5,
			firstSeen: "2026-06-01",
			lastSeen: "2026-07-28",
		},
	],
	trajectory: [],
	moodSeries: [],
};

const effectivenessOutput: EffectivenessInsight = {
	techniques: [
		{
			slug: "box-breathing",
			name: "Box breathing",
			school: "CBT",
			usageCount: 8,
			avgMoodAfter48h: 6.9,
			baselineMood: 5.4,
			delta: 1.5,
			sampleSize: 8,
			lowConfidence: false,
		},
		{
			slug: "gratitude-log",
			name: "Gratitude log",
			school: "Positive psychology",
			usageCount: 2,
			avgMoodAfter48h: null,
			baselineMood: null,
			delta: null,
			sampleSize: 2,
			lowConfidence: true,
		},
	],
	recommendations: [],
};

const patternsOutput: PatternsInsight = {
	weekday: [
		{ weekday: 1, avgRating: 7.2, checkinCount: 6 },
		{ weekday: 3, avgRating: 5.1, checkinCount: 5 },
	],
	timeOfDay: [],
	earlyWarning: { active: true, message: "Ratings have dipped for three days in a row — consider reaching out for support." },
	triggers: [{ label: "Poor sleep", evidenceCount: 4 }],
	goals: [],
	tagCorrelations: [{ tag: "sleep_troubles", avgRating: 3.8, checkinCount: 4 }],
};

const sessionCompleteOutput = {
	techniqueName: "Box breathing",
	outcomeSummary: "Practiced 4-4-4 breathing for five minutes; reported feeling calmer afterward.",
};

const techniqueOutput = {
	results: [
		{
			slug: "box-breathing",
			name: "Box Breathing (4-4-4-4)",
			description: "Equal-ratio breathing technique to restore calm, regulate autonomic nervous system, and reduce acute anxiety.",
			url: "/library/techniques/box-breathing",
		},
		{
			slug: "5-4-3-2-1-grounding",
			name: "5-4-3-2-1 Sensory Grounding",
			description: "Engage all five senses to anchor attention in the present moment during moments of stress or panic.",
			url: "/library/techniques/5-4-3-2-1-grounding",
		},
	],
	sessionContext: "You mentioned your chest goes tight before standups.",
	generic: { title: "Pre-standup steadying practice" },
};

/** What a search that matched nothing looks like now: the general-session
 * option is the whole card, instead of the old "No matching techniques
 * found." dead end. */
const techniqueEmptyOutput = {
	results: [],
	sessionContext: "You've been describing grief since your grandmother died last week.",
	generic: { title: "Sitting with grief practice" },
};

const presentChoicesOutput = {
	question: "You're feeling steady today — brief or focused?",
	options: ["Do a short exercise", "Start a focused session"],
};

const billingStatusOutput = {
	tierName: "Pro Companion",
	hasSubscription: true,
	creditsBalance: 850,
	tierCredits: 1000,
	periodEnd: "2026-09-01",
	cancelAtPeriodEnd: false,
	status: "active",
	url: "/account/billing",
};

const meta = {
	title: "Chat/Chat Tools",
	component: ChatCard,
	tags: ["autodocs"],
	parameters: { layout: "padded" },
} satisfies Meta<typeof ChatCard>;

export default meta;
// Untyped StoryObj: every story here supplies its own `render` for a
// different card component than `meta.component`, so there are no args to
// check against ChatCard's own props.
type Story = StoryObj;

export const Goals: Story = {
	render: () => <GoalsCard part={toolPart("tool-goals_list", goalsOutput)} />,
};

export const GoalsEmpty: Story = {
	render: () => <GoalsCard part={toolPart("tool-goals_list", { goals: [] })} />,
};

export const CheckinsList: Story = {
	render: () => <CheckinsListCard part={toolPart("tool-checkins_review", checkinsListOutput, "output-available", { view: "list" })} />,
};

export const CheckinsTrend: Story = {
	render: () => <CheckinsListCard part={toolPart("tool-checkins_review", checkinsTrendOutput, "output-available", { view: "trend" })} />,
};

export const ReportsList: Story = {
	render: () => <ReportsListCard part={toolPart("tool-reports_list", reportsListOutput)} />,
};

export const InsightsThemes: Story = {
	render: () => (
		<InsightsCard part={toolPart("tool-insights_get", { kind: "themes", empty: false, payload: themesOutput })} />
	),
};

export const InsightsEffectiveness: Story = {
	render: () => (
		<InsightsCard
			part={toolPart("tool-insights_get", { kind: "effectiveness", empty: false, payload: effectivenessOutput })}
		/>
	),
};

export const InsightsPatterns: Story = {
	render: () => (
		<InsightsCard part={toolPart("tool-insights_get", { kind: "patterns", empty: false, payload: patternsOutput })} />
	),
};

export const Technique: Story = {
	render: () => (
		<TechniqueCard
			part={toolPart("tool-techniques_search", techniqueOutput)}
			onStartSession={(request) => console.log("[story] start session", request)}
		/>
	),
};

/** Every start button on this card is the only way a session opens — the model
 * has no tool that can (packages/ai/src/chat/tools.ts). */
export const TechniqueNoMatches: Story = {
	render: () => (
		<TechniqueCard
			part={toolPart("tool-techniques_search", techniqueEmptyOutput)}
			onStartSession={(request) => console.log("[story] start session", request)}
		/>
	),
};

export const BillingStatus: Story = {
	render: () => <BillingStatusCard part={toolPart("tool-billing_status", billingStatusOutput)} />,
};

export const SessionComplete: Story = {
	render: () => <SessionCompleteCard part={toolPart("tool-session_complete", sessionCompleteOutput)} />,
};

/** Live in the canvas — click a button or press 1/2 to see the picked state
 * settle in, same as a real turn. Unlike the data cards above, this one
 * hugs its content width (a chat bubble, not a full-width panel) and carries
 * the highlight gradient since it's the turn's main call-to-action. */
function PresentChoicesDemo() {
	const [picked, setPicked] = useState<string | null>(null);
	return (
		<PresentChoicesCard
			part={toolPart("tool-present_choices", presentChoicesOutput)}
			interactive
			picked={picked}
			onSelect={setPicked}
		/>
	);
}

export const PresentChoices: Story = {
	render: () => <PresentChoicesDemo />,
};

export const PresentChoicesAnswered: Story = {
	name: "PresentChoices (answered)",
	render: () => (
		<PresentChoicesCard
			part={toolPart("tool-present_choices", presentChoicesOutput)}
			interactive={false}
			picked="Do a short exercise"
			onSelect={() => {}}
		/>
	),
};

/** The opt-out row is what keeps the composer lock from being a dead end, so
 * it's worth seeing picked: a question can be declined without answering it. */
export const PresentChoicesOptedOut: Story = {
	name: "PresentChoices (opted out)",
	render: () => (
		<PresentChoicesCard
			part={toolPart("tool-present_choices", presentChoicesOutput)}
			interactive={false}
			picked={CHOICE_OPT_OUT_LABEL}
			onSelect={() => {}}
		/>
	),
};

/** `optional: true` — the synthetic greeting `/you` builds itself. No opt-out
 * row (there's nothing to decline) and it never locks the composer. */
export const PresentChoicesGreeting: Story = {
	name: "PresentChoices (optional greeting)",
	render: () => (
		<PresentChoicesCard
			part={toolPart("tool-present_choices", {
				question: "Good afternoon, Joel. Where would you like to pick up?",
				options: ["Resume Box breathing"],
				optional: true,
			})}
			interactive
			picked={null}
			onSelect={() => {}}
		/>
	),
};

export const Pending: Story = {
	name: "Pending (in flight)",
	render: () => (
		<div className="flex flex-col gap-4">
			<GoalsCard part={toolPart("tool-goals_list", undefined, "input-streaming")} />
			<CheckinsListCard part={toolPart("tool-checkins_review", undefined, "input-streaming")} />
			<PresentChoicesCard
				part={toolPart("tool-present_choices", undefined, "input-streaming")}
				interactive
				picked={null}
				onSelect={() => {}}
			/>
		</div>
	),
};

/** #122's tabbed dashboard — a turn that called more than one data tool folds
 * into one grouped card instead of stacking N standalone panels. */
export const GroupedDashboard: Story = {
	name: "Grouped (multi-tool turn)",
	render: () => (
		<ChatCardGroup
			parts={[
				toolPart("tool-checkins_review", checkinsTrendOutput, "output-available", { view: "trend" }),
				toolPart("tool-checkins_review", checkinsListOutput, "output-available", { view: "list" }),
				toolPart("tool-goals_list", goalsOutput),
				toolPart("tool-billing_status", billingStatusOutput),
			]}
		/>
	),
};

/* Behind-the-scenes tool calls (`ToolActivity`): a muted one-liner in the
 * thread that expands into what each call actually did. Everything below is
 * built from the real `input`/`output` shapes in packages/ai/src/chat/tools.ts.
 *
 * Wrapped in `max-w-prose` because that's the width message-row.tsx gives it —
 * without it a long quoted note runs the full viewport here and wraps in the
 * app, which would hide exactly the overflow these stories exist to catch. */
function ThreadWidth({ children }: { children: React.ReactNode }) {
	return <div className="min-w-0 max-w-prose">{children}</div>;
}

export const Activity: Story = {
	name: "Activity (single call)",
	render: () => (
		<ThreadWidth>
			<ToolActivity
				parts={[
					activityPart("tool-intake_note_save", {
						input: {
							topic: "history",
							content:
								"It's been on and off since their early twenties, worse in winter, and this stretch has run about three months — longer than the previous ones.",
						},
						output: { saved: "history", remaining: ["risk", "goals"], readyToComplete: false },
					}),
				]}
			/>
		</ThreadWidth>
	),
};

export const ActivityRun: Story = {
	name: "Activity (several calls in one turn)",
	render: () => (
		<ThreadWidth>
			<ToolActivity
				parts={[
					activityPart("tool-checkins_save", {
						input: { rating: 7, note: "Slept badly but the walk helped", tags: ["work", "sleep"] },
						output: { id: "c1", rating: 7, note: "Slept badly but the walk helped", tags: ["work", "sleep"] },
					}),
					activityPart("tool-intake_note_save", {
						input: { topic: "risk", content: "No thoughts of self-harm, now or before." },
						output: { saved: "risk", remaining: [], readyToComplete: true },
					}),
					activityPart("tool-goals_manage", {
						input: { action: "save", label: "Sleep before midnight", status: "mentioned" },
						output: { id: "g9", label: "Sleep before midnight", status: "mentioned" },
					}),
				]}
			/>
		</ThreadWidth>
	),
};

export const ActivityPending: Story = {
	name: "Activity (in flight)",
	render: () => (
		<ThreadWidth>
			<ToolActivity
				parts={[
					activityPart(
						"tool-intake_note_save",
						{ input: { topic: "presenting", content: "Work stress that stopped feeling temporary." } },
						"input-available"
					),
				]}
			/>
		</ThreadWidth>
	),
};

export const ActivityFailed: Story = {
	name: "Activity (failed call)",
	render: () => (
		<ThreadWidth>
			<ToolActivity
				parts={[
					activityPart(
						"tool-goals_manage",
						{
							input: { action: "save", label: "Run twice a week" },
							errorText: "Could not save that just now.",
						},
						"output-error"
					),
				]}
			/>
		</ThreadWidth>
	),
};

/** A call that never got its result — the step loop ended between the call and
 * the tool returning (execute.ts's `stopWhen`), so this is what stays on disk.
 * It reads as permanently pending rather than as an error, which is honest:
 * nobody knows whether the write landed. */
export const ActivityStuck: Story = {
	name: "Activity (no result recorded)",
	render: () => (
		<ThreadWidth>
			<ToolActivity
				parts={[activityPart("tool-sessions_analyze", { input: { windowDays: 30 } }, "input-available")]}
			/>
		</ThreadWidth>
	),
};

/** An unmapped tool has nothing to expand, so it stays a plain line rather
 * than a disclosure that opens onto an empty panel. */
export const ActivityUnknownTool: Story = {
	name: "Activity (unmapped tool)",
	render: () => (
		<ThreadWidth>
			<ToolActivity parts={[activityPart("tool-some_new_tool", { output: { ok: true } })]} />
		</ThreadWidth>
	),
};

/** The detail lines for every remaining tool that reaches this renderer, so a
 * change to one output shape shows up here instead of in production. */
export const ActivityEveryTool: Story = {
	name: "Activity (every tool)",
	render: () => (
		<ThreadWidth>
			<div className="flex flex-col gap-2">
				<ToolActivity
					parts={[
						activityPart("tool-profile_save", {
							input: { name: "Sam", birthYear: 1991, pronouns: "they/them" },
							output: { saved: ["name", "birthYear", "pronouns"] },
						}),
					]}
				/>
				<ToolActivity
					parts={[activityPart("tool-intake_complete", { input: {}, output: { complete: true } })]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-goals_manage", {
							input: { action: "set_status", id: "g1", status: "progressing" },
							output: { id: "g1", label: "Sleep 7+ hours on weeknights", status: "progressing" },
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-goals_manage", {
							input: { action: "delete", id: "g3" },
							output: { id: "g3", deleted: true },
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-sessions_history", {
							input: { id: "s1" },
							output: {
								id: "s1",
								title: "Unpacking the Sunday dread",
								summary:
									"Worked through a thought record on Sunday-evening anxiety and landed on a smaller, testable version of the worry.",
							},
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-sessions_analyze", {
							input: { windowDays: 30 },
							output: {
								windowDays: 30,
								totalSessions: 9,
								totalTechniqueUsages: 14,
								mostUsedSchool: "CBT",
								trend: "up",
							},
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-recall_conversation_summaries", {
							input: { limit: 5 },
							output: [
								{ id: "r1", title: "Sunday dread" },
								{ id: "r2", title: "Talking to my manager" },
								{ id: "r3", title: "Sleep and screens" },
							],
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-save_conversation_summary", {
							input: {
								title: "Sleep and screens",
								summary:
									"Talked through the evening routine and agreed to try leaving the phone outside the bedroom for a week.",
							},
							output: { id: "cs1", title: "Sleep and screens" },
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-exercises_list", {
							input: {},
							output: {
								exercises: [
									{ slug: "thought-record-matrix", name: "Thought record" },
									{ slug: "grounding-54321-board", name: "5-4-3-2-1 grounding" },
									{ slug: "breathing-pacer", name: "Breathing pacer" },
								],
							},
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-exercise_present", {
							input: { exerciseSlug: "breathing-pacer", instructions: "Four counts in, six out, for two minutes." },
							output: { exerciseSlug: "breathing-pacer", instructions: "Four counts in, six out, for two minutes." },
						}),
					]}
				/>
				<ToolActivity
					parts={[
						activityPart("tool-exercise_save", {
							input: { exerciseSlug: "suds-distress-thermometer", data: {} },
							output: {
								saved: true,
								exerciseSlug: "suds-distress-thermometer",
								summary: "Distress went from 8 to 4 after grounding.",
								distressDrop: 4,
							},
						}),
					]}
				/>
			</div>
		</ThreadWidth>
	),
};
