"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { consumePendingRetry } from "@/lib/pending-retry";
import { toolOutput } from "./message-parts";
import { useChatErrors } from "./use-chat-errors";

type ReplyMetadata = { threadId?: string; truncated?: boolean };

/**
 * One live conversation with `/api/chat`: what the main chat and a practice
 * session have in common.
 *
 * Only the newest message is ever sent. The server keeps the history, so a tab
 * that is behind can't rewrite it.
 */
export function useConversation({
	threadId,
	initialMessages,
	answersOpening,
	retryKey,
}: {
	/** Undefined until someone's first message creates their main chat. */
	threadId: string | undefined;
	initialMessages: UIMessage[];
	/** Whether what is being sent replies to the opening on screen. */
	answersOpening?: (messages: UIMessage[]) => boolean;
	/** The path this conversation lives at, where checkout returns to. */
	retryKey: string;
}) {
	const threadIdRef = useRef(threadId);
	const answersOpeningRef = useRef(answersOpening);
	useEffect(() => {
		answersOpeningRef.current = answersOpening;
	});

	const [transport] = useState(
		() =>
			new DefaultChatTransport({
				api: "/api/chat",
				prepareSendMessagesRequest: ({ messages, trigger }) => ({
					body: {
						threadId: threadIdRef.current,
						message: messages.at(-1),
						...(trigger === "regenerate-message" ? { retry: true } : {}),
						...(answersOpeningRef.current?.(messages) ? { answersOpening: true } : {}),
					},
				}),
			})
	);

	const { messages, setMessages, sendMessage, status, error, regenerate, clearError } = useChat({
		transport,
		messages: initialMessages,
	});
	const busy = status === "submitted" || status === "streaming";
	const last = messages.at(-1);
	const metadata = last?.metadata as ReplyMetadata | undefined;

	useEffect(() => {
		if (metadata?.threadId) threadIdRef.current = metadata.threadId;
	}, [metadata?.threadId]);

	const { genericError } = useChatErrors({
		error,
		clearError,
		setMessages,
		returnPath: retryKey,
		messages,
	});

	const send = useCallback((text: string) => void sendMessage({ text }), [sendMessage]);

	// Back from checkout: mark the paywall card as settled and send what it
	// stopped.
	const upgraded = useSearchParams().get("upgraded") === "1";
	const pathname = usePathname();
	useEffect(() => {
		if (!upgraded || pathname !== retryKey) return;
		const blocked = last?.parts.some(
			(part) =>
				part.type === "tool-upgrade_required" &&
				toolOutput<{ resolved?: boolean }>(part)?.resolved !== true
		);
		if (!blocked) return;
		setMessages((current) =>
			current.map((message, index) =>
				index === current.length - 1 ? withUpgradeResolved(message) : message
			)
		);
		const text = consumePendingRetry(retryKey);
		if (text) send(text);
	}, [upgraded, pathname, retryKey, last, setMessages, send]);

	return {
		messages,
		setMessages,
		send,
		status,
		busy,
		threadIdRef,
		error: genericError,
		retry: () => {
			clearError();
			void regenerate();
		},
		truncated: !busy && last?.role === "assistant" && metadata?.truncated === true,
	};
}

function withUpgradeResolved(message: UIMessage): UIMessage {
	return {
		...message,
		parts: message.parts.map((part) =>
			part.type === "tool-upgrade_required"
				? { ...part, output: { ...(toolOutput<object>(part) ?? {}), resolved: true } }
				: part
		),
	} as UIMessage;
}
