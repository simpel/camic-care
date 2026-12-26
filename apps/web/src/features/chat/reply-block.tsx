"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useIsStreaming } from "@openuidev/react-lang";
import type { ChatBlockName } from "@repo/ai/chat";
import { ChatCardPending } from "@repo/ui/chat-cards";
import { Button } from "@repo/ui/shadcn/components/ui/button";

type State<T> = { status: "loading" } | { status: "failed" } | { status: "ready"; data: T | null };

/**
 * A reply component whose content is the person's own data. The assistant only
 * says which one to show; the values are loaded here, so it can't get one
 * wrong.
 *
 * Waits for the reply to finish: until then an argument may still be half
 * written.
 */
export function ReplyBlock<T>({
	name,
	params,
	pendingLabel,
	children,
}: {
	name: ChatBlockName;
	params?: Record<string, string | undefined>;
	pendingLabel: string;
	children: (data: T) => ReactNode;
}) {
	const streaming = useIsStreaming();
	const [attempt, setAttempt] = useState(0);
	const [state, setState] = useState<State<T>>({ status: "loading" });

	const query = new URLSearchParams({ name });
	for (const [key, value] of Object.entries(params ?? {})) {
		if (value !== undefined) query.set(key, value);
	}
	const search = query.toString();

	useEffect(() => {
		if (streaming) return;
		const abort = new AbortController();
		setState({ status: "loading" });
		fetch(`/api/chat/blocks?${search}`, { signal: abort.signal })
			.then(async (res) => {
				if (!res.ok) throw new Error(`block request failed: ${res.status}`);
				const { data } = (await res.json()) as { data: T | null };
				setState({ status: "ready", data });
			})
			.catch((err) => {
				if (abort.signal.aborted) return;
				console.error("[chat] failed to load a reply component", err);
				setState({ status: "failed" });
			});
		return () => abort.abort();
	}, [streaming, search, attempt]);

	if (state.status === "loading") return <ChatCardPending label={pendingLabel} />;
	if (state.status === "failed") {
		return (
			<p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
				Couldn&rsquo;t load this.
				<Button type="button" variant="link" size="sm" onClick={() => setAttempt((n) => n + 1)}>
					Try again
				</Button>
			</p>
		);
	}
	return state.data === null ? null : <>{children(state.data)}</>;
}
