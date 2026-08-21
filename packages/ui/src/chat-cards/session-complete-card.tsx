"use client";

import { CheckCircle2, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";

type SessionCompleteOutput = {
	techniqueName?: string | null;
	title?: string | null;
	outcomeSummary?: string | null;
	mainThreadUrl?: string | null;
	error?: string;
};

/**
 * Toned-down essential Session Wrap-Up component (#117).
 * Displays green checkmark indicator, session title, outcome summary,
 * optional "See session" CTA, and main navigation CTA.
 *
 * Shared by two different tools' cards (`SessionCompleteCard` below and
 * `session-reference-card.tsx`), which don't otherwise agree on which tool
 * produced this render — `tool`/`component` come from the caller rather
 * than being inferred here.
 */
export function SessionWrapUp({
	techniqueName,
	outcomeSummary,
	sessionUrl,
	backHref = "/",
	linkLabel = "Back to main thread",
	tool,
	component,
}: {
	techniqueName?: string | null;
	outcomeSummary?: string | null;
	sessionUrl?: string | null;
	backHref?: string | null;
	linkLabel?: string;
	tool?: string;
	component?: string;
}) {
	return (
		<ChatCard tool={tool} component={component}>
			<ChatCard.Body tool={tool} component={component}>
				<div className="flex flex-col gap-2 py-0.5">
					{/* Header Row: Check icon + Title + Action buttons */}
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div className="flex items-center gap-2">
							<CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
							<span className="text-sm font-semibold text-foreground">
								{techniqueName ? `${techniqueName} session completed` : "Session completed"}
							</span>
						</div>

						<div className="flex items-center gap-2">
							{sessionUrl && (
								<Button
									variant="outline"
									size="sm"
									className="text-xs gap-1.5"
									render={<Link href={sessionUrl} />}
									nativeButton={false}
								>
									<ExternalLink className="size-3.5" />
									See session
								</Button>
							)}

							{backHref && (
								<Button
									variant="outline"
									size="sm"
									className="text-xs"
									render={<Link href={backHref} />}
									nativeButton={false}
								>
									{linkLabel}
								</Button>
							)}
						</div>
					</div>

					{/* Outcome Summary text */}
					{outcomeSummary ? (
						<p className="text-xs text-muted-foreground leading-relaxed">
							&ldquo;{outcomeSummary}&rdquo;
						</p>
					) : (
						<p className="text-xs text-muted-foreground/60 italic">
							No outcome recorded.
						</p>
					)}
				</div>
			</ChatCard.Body>
		</ChatCard>
	);
}

/** Renders `session_complete` (packages/ai/src/chat/tools.ts) inline at session close. */
export function SessionCompleteCard({ part }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<SessionCompleteOutput>(part);
	const tool = toolNameFromPart(part);
	const component = "SessionCompleteCard";
	if (failed) return null;
	if (pending) return <ChatCardPending label="Wrapping up this session…" tool={tool} component={component} />;
	if (output?.error) return null;

	return (
		<SessionWrapUp
			techniqueName={output?.techniqueName}
			outcomeSummary={output?.outcomeSummary}
			sessionUrl={output?.mainThreadUrl}
			backHref="/"
			tool={tool}
			component={component}
		/>
	);
}
