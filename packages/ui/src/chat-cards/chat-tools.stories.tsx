import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { UIMessage } from "ai";
import type { EffectivenessInsight, PatternsInsight, ThemesInsight } from "@repo/ai/insights";
import { BillingStatusCard } from "./billing-status-card";
import { ChatCard, ChatCardPending } from "./chat-card";
import { Choices } from "./choices";
import { GoalsCard, type GoalRow } from "./goals-card";
import { InsightsCard } from "./insights-card";
import { MoodTrendCard } from "./mood-trend-card";
import { RatingScale } from "./rating-scale";
import { RecentCheckinsCard, type CheckinRow } from "./recent-checkins-card";
import { ReportsListCard, type ReportRow } from "./reports-list-card";
import { SessionWrapUp } from "./session-wrap-up";
import { SessionsListCard } from "./sessions-list-card";
import { TechniqueCard } from "./technique-card";
import { ToolActivity } from "./tool-activity";

type ToolPart = UIMessage["parts"][number];

/** A mock tool call. A failed one carries no output, and what it says is fixed,
 * so `input` and the name are all it needs. */
function activityPart(
	type: string,
	fields: { input?: unknown; output?: unknown },
	state: "output-available" | "output-error" | "input-available" | "input-streaming" = "output-available"
): ToolPart {
	return { type, state, ...fields } as unknown as ToolPart;
}

const goals: GoalRow[] = [
	{ id: "g1", label: "Sleep 7+ hours on weeknights", status: "progressing", lastMentioned: "2026-07-30" },
	{ id: "g2", label: "Journal after work", status: "mentioned", lastMentioned: "2026-07-18" },
	{ id: "g3", label: "Walk at lunch", status: "achieved", lastMentioned: "2026-06-02" },
];

const checkins: CheckinRow[] = [
	{ id: "c1", rating: 7, note: "Good day, felt productive.", tags: ["work", "energised"], createdAt: "2026-08-01" },
	{ id: "c2", rating: 4, note: "Rough night, slept badly.", tags: ["sleep_troubles"], createdAt: "2026-07-31" },
	{ id: "c3", rating: 6, note: null, tags: [], createdAt: "2026-07-30" },
];

const reports: ReportRow[] = [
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
];

const trend = {
	windowDays: 30,
	checkinCount: 24,
	averageRating: 6.4,
	priorAverageRating: 5.6,
	delta: 0.8,
	trend: "up" as const,
	points: Array.from({ length: 12 }, (_, i) => ({
		date: `2026-08-${String(i * 2 + 1).padStart(2, "0")}`,
		avgRating: Math.round((5 + Math.sin(i / 2) * 2) * 10) / 10,
		checkinCount: 2,
	})),
};

const technique = {
	slug: "box-breathing",
	name: "Box Breathing",
	tagline: "Even counts in and out, to settle a racing body.",
	durationMinutesMin: 3,
	durationMinutesMax: 5,
};

const noop = () => {};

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

const meta = {
	title: "Chat/Cards",
	component: ChatCard,
	parameters: { layout: "padded" },
	args: { children: null },
} satisfies Meta<typeof ChatCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Goals: Story = {
	render: () => <GoalsCard goals={goals} onAdd={noop} onDelete={async () => {}} />,
};
export const GoalsEmpty: Story = {
	render: () => <GoalsCard goals={[]} onAdd={noop} onDelete={async () => {}} />,
};
export const MoodTrend: Story = { render: () => <MoodTrendCard data={trend} /> };
export const MoodTrendEmpty: Story = {
	render: () => (
		<MoodTrendCard
			data={{ ...trend, checkinCount: 0, averageRating: null, points: [], trend: "new" }}
		/>
	),
};
export const RecentCheckins: Story = { render: () => <RecentCheckinsCard checkins={checkins} /> };
export const Reports: Story = { render: () => <ReportsListCard reports={reports} /> };
export const InsightThemes: Story = {
	render: () => <InsightsCard data={{ kind: "themes", empty: false, payload: themesOutput }} />,
};
export const InsightEffectiveness: Story = {
	render: () => (
		<InsightsCard data={{ kind: "effectiveness", empty: false, payload: effectivenessOutput }} />
	),
};
export const InsightPatterns: Story = {
	render: () => <InsightsCard data={{ kind: "patterns", empty: false, payload: patternsOutput }} />,
};
export const InsightEmpty: Story = {
	render: () => <InsightsCard data={{ kind: "overview", empty: true }} />,
};
export const Sessions: Story = {
	render: () => (
		<SessionsListCard
			sessions={[
				{ id: "s1", title: "Box Breathing", createdAt: "2026-08-01", status: "in_progress", technique: "Box Breathing", url: "/sessions/s1" },
				{ id: "s2", title: "Sleep and work", createdAt: "2026-07-20", status: "completed", technique: null, url: "/sessions/s2" },
				{ id: "s3", title: "5-4-3-2-1 Grounding", createdAt: "2026-07-02", status: "completed", technique: null, url: null },
			]}
		/>
	),
};
export const TechniqueSuggested: Story = {
	render: () => (
		<TechniqueCard
			technique={technique}
			reason="You said your chest is tight before every call."
			onStart={noop}
		/>
	),
};
export const TechniqueOffered: Story = {
	render: () => <TechniqueCard technique={technique} onStart={noop} onDismiss={noop} />,
};
export const TechniqueStarting: Story = {
	render: () => <TechniqueCard technique={technique} onStart={noop} starting onDismiss={noop} />,
};
export const TechniqueUnfinished: Story = {
	render: () => <TechniqueCard technique={{ ...technique, openSessionId: "s1" }} onStart={noop} />,
};
export const Plan: Story = {
	render: () => (
		<BillingStatusCard
			data={{
				tierName: "Free",
				hasSubscription: false,
				creditsBalance: 12,
				tierCredits: 50,
				status: "active",
				url: "/account/billing",
			}}
		/>
	),
};
export const WrapUp: Story = {
	render: () => (
		<SessionWrapUp
			techniqueName="Box Breathing"
			outcomeSummary="You slowed your breathing before tomorrow's call and noticed your shoulders drop."
			before={7}
			after={4}
			link={{ href: "/you", label: "Back to chat" }}
		/>
	),
};
export const WrapUpPending: Story = {
	render: () => <SessionWrapUp techniqueName="Box Breathing" summaryPending />,
};

function ChoicesDemo() {
	const [picked, setPicked] = useState<string | null>(null);
	return (
		<Choices
			options={["What I said", "How they looked at me", "Something else"]}
			interactive={picked === null}
			picked={picked}
			onSelect={setPicked}
		/>
	);
}
export const ChoicesLive: Story = { render: () => <ChoicesDemo /> };

export const Scale: Story = {
	render: () => (
		<RatingScale
			min={0}
			max={10}
			lowLabel="none at all"
			highLabel="as strong as it gets"
			onSelect={noop}
			onDecline={noop}
		/>
	),
};
/** The measure the app gives this row, so long notes wrap here as they do there. */
function ThreadWidth({ children }: { children: React.ReactNode }) {
	return <div className="min-w-0 max-w-prose">{children}</div>;
}

export const Pending: Story = { render: () => <ChatCardPending label="Loading your sessions…" /> };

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
						{ input: { action: "save", label: "Run twice a week" } },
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
