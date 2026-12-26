"use client";

import type { AnchorHTMLAttributes } from "react";
import type { UIMessage } from "ai";
import { Scissors } from "lucide-react";
import { Message, MessageContent, MessageResponse } from "@repo/ui/components/ai-elements/message";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Button } from "@repo/ui/shadcn/components/ui/button";

export type MessagePart = UIMessage["parts"][number];

export function isToolPart(part: MessagePart): boolean {
	return part.type === "dynamic-tool" || part.type.startsWith("tool-");
}

/** What a finished tool call returned, or null while it runs or if it failed. */
export function toolOutput<T>(part: MessagePart): T | null {
	const { state, output } = part as { state?: string; output?: unknown };
	return state === "output-available" && output ? (output as T) : null;
}

export function textOf(message: UIMessage | undefined): string {
	return (message?.parts ?? [])
		.flatMap((part) => (part.type === "text" ? [part.text] : []))
		.join("")
		.trim();
}

/** What the person said next after each assistant message, by its id. A tap on
 * an answer is sent as their next message, so this is how a set of choices
 * knows which one was picked, live and after a reload. */
export function repliesByMessage(messages: UIMessage[]): Map<string, string> {
	const replies = new Map<string, string>();
	let waiting: string[] = [];
	for (const message of messages) {
		if (message.role !== "user") {
			waiting.push(message.id);
			continue;
		}
		const text = textOf(message);
		for (const id of waiting) replies.set(id, text);
		waiting = [];
	}
	return replies;
}

function MarkdownLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
	const internal = props.href?.startsWith("/");
	return <a {...props} {...(internal ? {} : { target: "_blank", rel: "noopener noreferrer" })} />;
}

const MARKDOWN_COMPONENTS = { a: MarkdownLink };

export function Prose({ children }: { children: string }) {
	return (
		<MessageResponse
			className="break-words [&>*+*]:mt-3 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:no-underline [&_li+li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
			components={MARKDOWN_COMPONENTS}
		>
			{children}
		</MessageResponse>
	);
}

export function UserMessage({ text }: { text: string }) {
	return (
		<Message
			from="user"
			className="max-w-full animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
		>
			<MessageContent className="max-w-prose rounded-2xl border-0 px-4 py-3 text-sm group-[.is-user]:ml-auto group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground">
				{/* Their own words, shown as typed. */}
				<p className="break-words whitespace-pre-wrap">{text}</p>
			</MessageContent>
		</Message>
	);
}

/** The assistant's side: no bubble, so words and components read as one reply. */
export function AssistantMessage({ children }: { children: React.ReactNode }) {
	return (
		<Message
			from="assistant"
			className="max-w-full animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
		>
			<MessageContent className="w-full max-w-prose gap-4 overflow-visible bg-transparent p-0 text-base">
				{children}
			</MessageContent>
		</Message>
	);
}

/** Nothing has arrived yet. */
export function ThinkingIndicator({ label = "Thinking…" }: { label?: string }) {
	return (
		<div className="animate-in fade-in-0 duration-300" role="status">
			<Shimmer as="span" className="text-sm">
				{label}
			</Shimmer>
		</div>
	);
}

/** The reply ran out of room rather than ending (finish reason "length"). */
export function TruncatedNotice({
	onContinue,
	disabled,
}: {
	onContinue: () => void;
	disabled: boolean;
}) {
	return (
		<div className="flex items-center gap-2 text-xs text-muted-foreground">
			<Scissors className="size-3.5 shrink-0" aria-hidden />
			<span>That reply got cut off.</span>
			<Button type="button" variant="link" size="sm" disabled={disabled} onClick={onContinue}>
				Continue
			</Button>
		</div>
	);
}
