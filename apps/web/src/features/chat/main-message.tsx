"use client";

import { useState } from "react";
import Link from "next/link";
import type { UIMessage } from "ai";
import { Renderer } from "@openuidev/react-lang";
import {
	Choices,
	SessionWrapUp,
	TechniqueCard,
	ToolActivity,
	type TechniqueCardData,
} from "@repo/ui/chat-cards";
import {
	AssistantMessage,
	isToolPart,
	Prose,
	textOf,
	toolOutput,
	UserMessage,
	type MessagePart,
} from "./message-parts";
import { ReplyProvider, type ReplyContextValue } from "./reply-context";
import { replyLibrary } from "./reply-library";
import { replyToDraw } from "./reply-text";
import { UpgradeRequiredCard, type UpgradeRequiredOutput } from "./upgrade-required-card";

export type Offer = { offerId: string; technique: TechniqueCardData };

export type MainChatActions = Pick<ReplyContextValue, "send" | "startSession" | "starting"> & {
	startOffer: (offer: Offer) => void;
	dismissOffer: (offer: Offer) => void;
};

/** One of the assistant's replies: its words and components, or plain prose. */
export function ReplyText({
	text,
	streaming,
	context,
}: {
	text: string;
	streaming: boolean;
	context: ReplyContextValue;
}) {
	const { prose, program } = replyToDraw(text, streaming);
	return (
		<ReplyProvider value={context}>
			{prose && <Prose>{prose}</Prose>}
			{program && <Renderer response={program} library={replyLibrary} isStreaming={streaming} />}
		</ReplyProvider>
	);
}

/** One message in the main chat. */
export function MainMessage({
	message,
	live,
	streaming,
	reply,
	actions,
}: {
	message: UIMessage;
	live: boolean;
	streaming: boolean;
	/** What they said next. */
	reply: string | undefined;
	actions: MainChatActions;
}) {
	if (message.role === "user") return <UserMessage text={textOf(message)} />;

	const { send, startSession, starting } = actions;
	const context: ReplyContextValue = { live, reply, send, startSession, starting };
	const blocks: React.ReactNode[] = [];
	let offer: Offer | null = null;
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
			blocks.push(<ReplyText key={key} text={part.text} streaming={streaming} context={context} />);
		} else if (part.type === "data-offer") {
			offer = (part as { data: Offer }).data;
		} else if (isToolPart(part)) {
			const drawn = drawStoredPart(part, reply);
			if (drawn === undefined) {
				activity.push(part);
			} else {
				flush(key);
				if (drawn) blocks.push(<div key={key}>{drawn}</div>);
			}
		}
	});
	flush(message.id);

	// Decided before the reply was written, but it belongs after it.
	if (offer && !streaming) {
		blocks.push(<OfferCard key="offer" offer={offer} live={live} actions={actions} />);
	}
	return blocks.length > 0 ? <AssistantMessage>{blocks}</AssistantMessage> : null;
}

/** A session the app offers without being asked. */
function OfferCard({
	offer,
	live,
	actions,
}: {
	offer: Offer;
	live: boolean;
	actions: MainChatActions;
}) {
	const [dismissed, setDismissed] = useState(false);
	if (dismissed) {
		return <p className="text-sm text-muted-foreground">OK, not {offer.technique.name}.</p>;
	}
	return (
		<TechniqueCard
			technique={offer.technique}
			// An offer belongs to the moment it was made in. Its page still works.
			onStart={live ? () => actions.startOffer(offer) : undefined}
			starting={actions.starting === offer.technique.slug}
			disabled={actions.starting !== null}
			onDismiss={
				live
					? () => {
							setDismissed(true);
							actions.dismissOffer(offer);
						}
					: undefined
			}
		/>
	);
}

/**
 * Parts the app itself writes into the conversation, and questions from before
 * replies had components. Undefined means it has no drawing of its own and is
 * listed as something the assistant did.
 */
function drawStoredPart(part: MessagePart, reply: string | undefined): React.ReactNode | undefined {
	switch (part.type) {
		case "tool-upgrade_required": {
			const output = toolOutput<UpgradeRequiredOutput>(part);
			return output && <UpgradeRequiredCard data={output} />;
		}
		case "tool-session_reference": {
			const output = toolOutput<{
				sessionId?: string;
				techniqueName?: string | null;
				outcomeSummary?: string | null;
				url?: string | null;
			}>(part);
			if (!output) return null;
			const href = output.sessionId ? `/sessions/${output.sessionId}` : output.url;
			return (
				<SessionWrapUp
					techniqueName={output.techniqueName}
					outcomeSummary={output.outcomeSummary}
					link={href ? { href, label: "View session" } : null}
				/>
			);
		}
		case "tool-sessions_start": {
			const output = toolOutput<{ threadId?: string; techniqueName?: string }>(part);
			if (!output?.threadId) return null;
			return (
				<p className="text-sm text-muted-foreground">
					Started a session:{" "}
					<Link className="underline underline-offset-2" href={`/sessions/${output.threadId}`}>
						{output.techniqueName ?? "Practice session"}
					</Link>
				</p>
			);
		}
		case "tool-present_choices": {
			const output = toolOutput<{ question?: string | null; options?: string[] }>(part);
			if (!output) return null;
			return (
				<div className="flex flex-col gap-3">
					{output.question && <Prose>{output.question}</Prose>}
					<Choices
						options={output.options ?? []}
						interactive={false}
						picked={output.options?.find((option) => option === reply) ?? null}
						onSelect={() => {}}
					/>
				</div>
			);
		}
		case "tool-request_mood_rating":
		case "tool-distress_rating": {
			const question = toolOutput<{ question?: string }>(part)?.question;
			return question ? <Prose>{question}</Prose> : null;
		}
		default:
			return undefined;
	}
}
