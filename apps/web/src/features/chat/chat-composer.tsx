"use client";

import { useState } from "react";
import type { ChatStatus } from "ai";
import {
	PromptInput,
	PromptInputBody,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	PromptInputTools,
} from "@repo/ui/components/ai-elements/prompt-input";
import { AppName } from "@/src/components/app-name";

/** The one text box: main chat, sessions and the landing page. Typing is never
 * blocked, only sending, while a reply is on its way. */
export function ChatComposer({
	onSend,
	status = "ready",
	placeholder = "Tell me what's on your mind…",
}: {
	onSend: (text: string) => void;
	status?: ChatStatus;
	placeholder?: string;
}) {
	const [input, setInput] = useState("");
	const busy = status === "submitted" || status === "streaming";

	return (
		<div className="flex w-full flex-col gap-2">
			<PromptInput
				onSubmit={({ text }) => {
					const trimmed = text.trim();
					if (!trimmed || busy) return;
					setInput("");
					onSend(trimmed);
				}}
			>
				<PromptInputBody>
					<PromptInputTextarea
						value={input}
						onChange={(event) => setInput(event.target.value)}
						placeholder={placeholder}
						aria-label="Your message"
					/>
				</PromptInputBody>
				<PromptInputFooter>
					<PromptInputTools />
					<PromptInputSubmit
						// A failure has its own banner with its own way on.
						status={status === "error" ? "ready" : status}
						disabled={busy || input.trim().length === 0}
						aria-label="Send message"
					/>
				</PromptInputFooter>
			</PromptInput>
			<p className="text-center text-xs text-muted-foreground">
				<AppName /> can make mistakes. It isn&rsquo;t a substitute for care from a qualified
				professional.
			</p>
		</div>
	);
}
