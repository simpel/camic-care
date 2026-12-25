"use client";

import type { UIMessage } from "ai";
import { CheckCircle2, Circle } from "lucide-react";
import { Choices, RatingScale, ToolActivity } from "@repo/ui/chat-cards";
import {
	AssistantMessage,
	isToolPart,
	Prose,
	textOf,
	toolOutput,
	UserMessage,
	type MessagePart,
} from "@/src/features/chat/message-parts";
import {
	UpgradeRequiredCard,
	type UpgradeRequiredOutput,
} from "@/src/features/chat/upgrade-required-card";
import { EXERCISES } from "./exercises";
import { DECLINED_RATING, exerciseReply, isExerciseReply, ratingFromReply } from "./session-replies";

type SessionActions = { sessionId: string; threadId: string | null; send: (text: string) => void };

async function post(url: string, body: unknown) {
	const res = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!res.ok) throw new Error(`${url} failed: ${res.status}`);
}

/** One message in a practice session. */
export function SessionMessage({
	message,
	live,
	reply,
	...actions
}: SessionActions & {
	message: UIMessage;
	/** Whether what this message asks is still waiting for an answer. */
	live: boolean;
	/** What they said next. */
	reply: string | undefined;
}) {
	if (message.role === "user") return <UserMessage text={textOf(message)} />;

	const blocks: React.ReactNode[] = [];
	let activity: MessagePart[] = [];
	const flush = (key: string) => {
		if (activity.length > 0) blocks.push(<ToolActivity key={`${key}-activity`} parts={activity} />);
		activity = [];
	};

	message.parts.forEach((part, index) => {
		const key = `${message.id}-${index}`;
		if (part.type === "text") {
			if (!part.text.trim()) return;
			flush(key);
			blocks.push(<Prose key={key}>{part.text}</Prose>);
			return;
		}
		if (!isToolPart(part)) return;
		const drawn = <SessionPart part={part} live={live} reply={reply} {...actions} />;
		if (DRAWN_PARTS.has(part.type) && toolOutput(part)) {
			flush(key);
			blocks.push(<div key={key}>{drawn}</div>);
		} else if (!SILENT_PARTS.has(part.type) || toolOutput<{ error?: string }>(part)?.error) {
			activity.push(part);
		}
	});
	flush(message.id);

	return blocks.length > 0 ? <AssistantMessage>{blocks}</AssistantMessage> : null;
}

const DRAWN_PARTS = new Set([
	"tool-distress_rating",
	"tool-present_choices",
	"tool-exercise_present",
	"tool-upgrade_required",
]);

/** Shown some other way: the wrap-up is drawn once, under the whole session,
 * and a component still on its way needs no line announcing it. */
const SILENT_PARTS = new Set([...DRAWN_PARTS, "tool-session_complete"]);

function SessionPart({
	part,
	live,
	reply,
	sessionId,
	threadId,
	send,
}: SessionActions & { part: MessagePart; live: boolean; reply: string | undefined }) {
	switch (part.type) {
		case "tool-distress_rating": {
			const output = toolOutput<{
				phase: "pre" | "post";
				question?: string;
				min: number;
				max: number;
			}>(part)!;
			const answer = (distress: number | null) => {
				// The conversation carries on either way: a reading that failed to
				// save is a gap in the record, not a reason to stop someone here.
				post("/api/practice-ratings", {
					threadId,
					phase: output.phase,
					distress,
					skipped: distress === null,
				}).catch((err) => console.error("[sessions] failed to save the rating", err));
				send(distress === null ? DECLINED_RATING : String(distress));
			};
			return (
				<div className="flex flex-col gap-3">
					{output.question && <p className="font-medium">{output.question}</p>}
					<RatingScale
						min={output.min}
						max={output.max}
						lowLabel="none at all"
						highLabel="as strong as it gets"
						selected={ratingFromReply(reply)}
						disabled={!live}
						onSelect={answer}
						onDecline={live ? () => answer(null) : undefined}
					/>
				</div>
			);
		}
		case "tool-present_choices": {
			const output = toolOutput<{ question?: string | null; options?: string[] }>(part)!;
			return (
				<div className="flex flex-col gap-3">
					{output.question && <Prose>{output.question}</Prose>}
					<Choices
						options={output.options ?? []}
						interactive={live}
						picked={output.options?.find((option) => option === reply) ?? null}
						onSelect={send}
					/>
				</div>
			);
		}
		case "tool-exercise_present": {
			const output = toolOutput<{ exerciseSlug: string; instructions?: string | null }>(part)!;
			const exercise = EXERCISES[output.exerciseSlug];
			if (!exercise) return null;
			if (!live) {
				const done = isExerciseReply(reply);
				const Icon = done ? CheckCircle2 : Circle;
				return (
					<p className="flex items-center gap-2 text-sm text-muted-foreground">
						<Icon className="size-4 shrink-0" aria-hidden />
						{exercise.name}
						{done ? ", done" : ", not finished"}
					</p>
				);
			}
			return (
				<exercise.Component
					exerciseSlug={output.exerciseSlug}
					instructions={output.instructions}
					threadId={threadId}
					// Throws when saving fails, which keeps the exercise open with
					// what they wrote still in it.
					onComplete={async ({ data, summary, distressDrop }) => {
						await post("/api/exercises", {
							sessionId,
							exerciseSlug: output.exerciseSlug,
							data,
							summary,
							distressDrop,
						});
						send(exerciseReply(summary));
					}}
				/>
			);
		}
		case "tool-upgrade_required":
			return <UpgradeRequiredCard data={toolOutput<UpgradeRequiredOutput>(part)!} />;
		default:
			return null;
	}
}
