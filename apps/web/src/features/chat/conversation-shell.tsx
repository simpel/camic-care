"use client";

import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import type { useStickToBottom } from "use-stick-to-bottom";
import {
	Conversation,
	ConversationContent,
	ConversationScrollButton,
} from "@repo/ui/components/ai-elements/conversation";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** A transcript that fills the space and scrolls, with whatever answers it
 * pinned underneath. */
export function ConversationShell({
	instance,
	children,
	error,
	onRetry,
	footer,
	className,
}: {
	instance: ReturnType<typeof useStickToBottom>;
	children: ReactNode;
	error: { message: string; retryable: boolean } | null;
	onRetry: () => void;
	footer?: ReactNode;
	className?: string;
}) {
	return (
		<>
			<Conversation instance={instance} className="min-h-0 flex-1">
				<ConversationContent className={cn("mx-auto container-narrow gap-6 pb-8", className)}>
					{children}
				</ConversationContent>
				<ConversationScrollButton />
			</Conversation>
			<div className="mx-auto flex w-full container-narrow flex-col gap-3 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
				{error && (
					<div
						role="alert"
						className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-destructive/40 px-3 py-2 text-sm"
					>
						<AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden />
						<span className="flex-1">{error.message}</span>
						{error.retryable && (
							<Button type="button" variant="outline" size="sm" onClick={onRetry}>
								Try again
							</Button>
						)}
					</div>
				)}
				{footer}
			</div>
		</>
	);
}
