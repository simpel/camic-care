import type { Meta, StoryObj } from "@storybook/react-vite";
import type { UIMessage } from "ai";
import type { EffectivenessInsight, PatternsInsight, ThemesInsight } from "@repo/ai/insights";
import { BillingStatusCard } from "./billing-status-card";
import { ChatCard } from "./chat-card";
import { ChatCardGroup } from "./chat-card-group";
import { CheckinsListCard } from "./checkins-list-card";
import { CheckinsTrendCard } from "./checkins-trend-card";
import { GoalsCard } from "./goals-card";
import { InsightsCard } from "./insights-card";
import { ReportsListCard } from "./reports-list-card";
import { SessionCompleteCard } from "./session-complete-card";
import { TechniqueCard } from "./technique-card";

type ToolPart = UIMessage["parts"][number];

/** Builds a mock tool-call part in the shape `readToolOutput` (./chat-card.tsx)
 * expects — `state`/`output` are all it reads off a part, so this is enough
 * to drive every card without a real `useChat` stream behind it. */
function toolPart(type: string, output: unknown, state: "output-available" | "output-error" | "input-streaming" = "output-available"): ToolPart {
	return { type, state, output } as unknown as ToolPart;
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
	render: () => <CheckinsListCard part={toolPart("tool-checkins_list", checkinsListOutput)} />,
};

export const CheckinsTrend: Story = {
	render: () => <CheckinsTrendCard part={toolPart("tool-checkins_trend", checkinsTrendOutput)} />,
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
	render: () => <TechniqueCard part={toolPart("tool-techniques_search", techniqueOutput)} />,
};

export const BillingStatus: Story = {
	render: () => <BillingStatusCard part={toolPart("tool-billing_status", billingStatusOutput)} />,
};

export const SessionComplete: Story = {
	render: () => <SessionCompleteCard part={toolPart("tool-session_complete", sessionCompleteOutput)} />,
};

export const Pending: Story = {
	name: "Pending (in flight)",
	render: () => (
		<div className="flex flex-col gap-4">
			<GoalsCard part={toolPart("tool-goals_list", undefined, "input-streaming")} />
			<CheckinsTrendCard part={toolPart("tool-checkins_trend", undefined, "input-streaming")} />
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
				toolPart("tool-checkins_trend", checkinsTrendOutput),
				toolPart("tool-checkins_list", checkinsListOutput),
				toolPart("tool-goals_list", goalsOutput),
				toolPart("tool-billing_status", billingStatusOutput),
			]}
		/>
	),
};
