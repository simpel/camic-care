"use client";

import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { createLibrary, defineComponent, useIsStreaming } from "@openuidev/react-lang";
import {
	MAX_CHOICES,
	REPLY_COMPONENTS,
	REPLY_ROOT,
	REPLY_ROOT_DESCRIPTION,
	type ReplyComponentName,
} from "@repo/ai/chat/openui";
import { MAX_MOOD_RATING, MIN_MOOD_RATING } from "@repo/db/constants";
import type { CheckinTrend } from "@repo/db/queries";
import {
	BillingStatusCard,
	Choices,
	GoalsCard,
	InsightsCard,
	MoodTrendCard,
	RatingScale,
	RecentCheckinsCard,
	ReportsListCard,
	SessionsListCard,
	TechniqueCard,
	type CheckinRow,
	type GoalRow,
	type InsightCardData,
	type PlanCardData,
	type ReportRow,
	type SessionListItem,
	type TechniqueCardData,
} from "@repo/ui/chat-cards";
import { deleteGoalAction } from "@/src/actions/goals";
import { Prose } from "./message-parts";
import { ReplyBlock } from "./reply-block";
import { useReply } from "./reply-context";

/**
 * The React half of the main chat's reply format. `@repo/ai/chat/openui` owns
 * what each component is called, what it is for and what it takes; this draws
 * them, one for one. A component added there and not here is a type error.
 */

type PropsOf<K extends ReplyComponentName> = z.infer<(typeof REPLY_COMPONENTS)[K]["props"]>;

function ReplyChoices({ options }: PropsOf<"Choices">) {
	const { live, reply, send } = useReply();
	const streaming = useIsStreaming();
	// Half-written answers would jump around under a thumb.
	if (streaming) return null;
	const offered = [...new Set(options.map((option) => option.trim()).filter(Boolean))].slice(
		0,
		MAX_CHOICES
	);
	return (
		<Choices
			options={offered}
			interactive={live}
			picked={offered.find((option) => option === reply) ?? null}
			onSelect={send}
		/>
	);
}

const CHECKIN_TOAST = "mood-checkin";
const checkinReply = (rating: number) => `I'm at ${rating} out of ${MAX_MOOD_RATING}.`;
const MOOD_RATINGS = Array.from(
	{ length: MAX_MOOD_RATING - MIN_MOOD_RATING + 1 },
	(_, i) => MIN_MOOD_RATING + i
);

function ReplyMoodCheckin({ question }: PropsOf<"MoodCheckin">) {
	const { live, reply, send } = useReply();
	const [pending, setPending] = useState<number | null>(null);

	async function save(rating: number) {
		setPending(rating);
		toast.loading("Saving your check-in…", { id: CHECKIN_TOAST });
		try {
			const res = await fetch("/api/checkins", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ rating }),
			});
			if (!res.ok) throw new Error(`check-in failed: ${res.status}`);
			toast.success("Check-in saved", { id: CHECKIN_TOAST });
			send(checkinReply(rating));
		} catch (err) {
			console.error("[chat] failed to save the check-in", err);
			toast.error("Couldn't save your check-in. Try again.", { id: CHECKIN_TOAST });
		} finally {
			setPending(null);
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<p className="font-medium">{question}</p>
			<RatingScale
				min={MIN_MOOD_RATING}
				max={MAX_MOOD_RATING}
				lowLabel="very low"
				highLabel="very good"
				selected={pending ?? MOOD_RATINGS.find((r) => checkinReply(r) === reply) ?? null}
				disabled={!live || pending !== null}
				onSelect={(rating) => void save(rating)}
			/>
		</div>
	);
}

function ReplyGoals() {
	const { live, send } = useReply();
	return (
		<ReplyBlock<{ goals: GoalRow[] }> name="Goals" pendingLabel="Loading your goals…">
			{({ goals }) => (
				<GoalsCard
					goals={goals}
					onAdd={live ? () => send("I'd like to add a goal.") : undefined}
					onDelete={async (goalId) => {
						const result = await deleteGoalAction(goalId);
						if (!result.ok) throw new Error(result.error);
					}}
				/>
			)}
		</ReplyBlock>
	);
}

function ReplySessionSuggestion({ slug, reason }: PropsOf<"SessionSuggestion">) {
	const { startSession, starting } = useReply();
	return (
		<ReplyBlock<TechniqueCardData>
			name="SessionSuggestion"
			params={{ slug }}
			pendingLabel="Loading the technique…"
		>
			{(technique) => (
				<TechniqueCard
					technique={technique}
					reason={reason}
					onStart={() => startSession(technique.slug)}
					starting={starting === technique.slug}
					disabled={starting !== null}
				/>
			)}
		</ReplyBlock>
	);
}

export const REPLY_RENDERERS: {
	[K in ReplyComponentName]: (props: PropsOf<K>) => React.ReactNode;
} = {
	Text: ({ content }) => <Prose>{content}</Prose>,
	Choices: (props) => <ReplyChoices {...props} />,
	MoodCheckin: (props) => <ReplyMoodCheckin {...props} />,
	MoodTrend: ({ days }) => (
		<ReplyBlock<CheckinTrend>
			name="MoodTrend"
			params={{ days: days?.toString() }}
			pendingLabel="Loading your check-ins…"
		>
			{(data) => <MoodTrendCard data={data} />}
		</ReplyBlock>
	),
	RecentCheckins: () => (
		<ReplyBlock<{ checkins: CheckinRow[] }>
			name="RecentCheckins"
			pendingLabel="Loading your check-ins…"
		>
			{({ checkins }) => <RecentCheckinsCard checkins={checkins} />}
		</ReplyBlock>
	),
	Insight: ({ view }) => (
		<ReplyBlock<InsightCardData>
			name="Insight"
			params={{ view }}
			pendingLabel="Loading your insights…"
		>
			{(data) => <InsightsCard data={data} />}
		</ReplyBlock>
	),
	Goals: () => <ReplyGoals />,
	PastSessions: () => (
		<ReplyBlock<SessionListItem[]> name="PastSessions" pendingLabel="Loading your sessions…">
			{(sessions) => <SessionsListCard sessions={sessions} />}
		</ReplyBlock>
	),
	SessionSuggestion: (props) => <ReplySessionSuggestion {...props} />,
	Reports: () => (
		<ReplyBlock<{ reports: ReportRow[] }> name="Reports" pendingLabel="Loading your reports…">
			{({ reports }) => <ReportsListCard reports={reports} />}
		</ReplyBlock>
	),
	Plan: () => (
		<ReplyBlock<PlanCardData> name="Plan" pendingLabel="Loading your plan…">
			{(data) => <BillingStatusCard data={data} />}
		</ReplyBlock>
	),
};

const components = (Object.keys(REPLY_COMPONENTS) as ReplyComponentName[]).map((name) => {
	const { description, props } = REPLY_COMPONENTS[name];
	const render = REPLY_RENDERERS[name] as (props: Record<string, unknown>) => React.ReactNode;
	return defineComponent({
		name,
		description,
		props: props as z.ZodObject,
		component: ({ props: values }) => <>{render(values as Record<string, unknown>)}</>,
	});
});

const root = defineComponent({
	name: REPLY_ROOT,
	description: REPLY_ROOT_DESCRIPTION,
	props: z.object({
		children: z.array(z.union(components.map((c) => c.ref) as [z.ZodType, z.ZodType])),
	}),
	component: ({ props, renderNode }) => (
		<div className="flex flex-col gap-4">{renderNode(props.children)}</div>
	),
});

export const replyLibrary = createLibrary({ root: REPLY_ROOT, components: [root, ...components] });
