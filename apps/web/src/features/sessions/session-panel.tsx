"use client";

import { useEffect, useState } from "react";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from "@repo/ui/shadcn/components/ui/sheet";
import { SessionClient, type FinishedSession } from "./session-client";
import type { SessionView } from "./types";

/** A session over the main chat. Closing it leaves the session open: it can be
 * continued here, on its own page or from the technique's page. */
export function SessionPanel({
	sessionId,
	onClose,
	onFinished,
}: {
	sessionId: string | null;
	onClose: () => void;
	onFinished: (finished: FinishedSession) => void;
}) {
	// Kept while the panel slides out, so it doesn't empty on the way.
	const [shownId, setShownId] = useState(sessionId);
	if (sessionId && sessionId !== shownId) setShownId(sessionId);

	return (
		<Sheet
			open={sessionId !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			disablePointerDismissal
		>
			<SheetContent
				side="right"
				className="gap-0 text-base data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
			>
				<SheetTitle className="sr-only">Practice session</SheetTitle>
				<SheetDescription className="sr-only">
					Closing this keeps the session, so you can continue it later.
				</SheetDescription>
				{shownId && <SessionLoader key={shownId} id={shownId} onFinished={onFinished} />}
			</SheetContent>
		</Sheet>
	);
}

function SessionLoader({
	id,
	onFinished,
}: {
	id: string;
	onFinished: (finished: FinishedSession) => void;
}) {
	const [session, setSession] = useState<SessionView | null>(null);
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		const abort = new AbortController();
		fetch(`/api/sessions/${id}`, { signal: abort.signal })
			.then(async (res) => {
				if (!res.ok) throw new Error(`session request failed: ${res.status}`);
				setSession((await res.json()) as SessionView);
			})
			.catch((err) => {
				if (abort.signal.aborted) return;
				console.error("[sessions] failed to load", err);
				setFailed(true);
			});
		return () => abort.abort();
	}, [id, attempt]);

	if (session) return <SessionClient session={session} variant="panel" onFinished={onFinished} />;
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
			{failed ? (
				<>
					<p>Couldn&rsquo;t open the session.</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							setFailed(false);
							setAttempt((n) => n + 1);
						}}
					>
						Try again
					</Button>
				</>
			) : (
				<Shimmer as="p" className="text-sm">
					Opening your session…
				</Shimmer>
			)}
		</div>
	);
}
