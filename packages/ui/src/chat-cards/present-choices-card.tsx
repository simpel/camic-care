"use client";

import { useEffect, useMemo } from "react";
import type { UIMessage } from "ai";
import { cva } from "class-variance-authority";
import { Check } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ChatCard, ChatCardPending, readToolOutput } from "./chat-card";

type PresentChoicesOutput = {
	question?: string | null;
	options?: string[];
	/** Set only on the synthetic greeting/invite card `/you` builds itself —
	 * an opening line with a shortcut or two, not a question anyone owes an
	 * answer to. Keeps that card out of the composer lock (chat-client.tsx's
	 * `blockingChoice`) and skips the opt-out row below, which would be
	 * meaningless on it. A real `present_choices` call never sets it. */
	optional?: boolean;
};

/** The always-present last option on every real question (never on an
 * `optional` card). The composer is locked while a question is unanswered, so
 * this row is what keeps that from being a dead end: it's a normal pick — sent
 * verbatim as the user's next message, same as any other option — that
 * releases the lock and tells the model to keep talking instead of pressing
 * for an answer. Exported so `choiceFrom` can count it as a valid answer when
 * matching a reply back to its offer. */
export const CHOICE_OPT_OUT_LABEL = "I'd rather not answer this yet — let's keep talking";

/** Mirrors `buttonVariants`' own cva shape (shadcn/components/ui/button.tsx)
 * rather than an inline `cn()` conditional — one variant dimension, whether
 * this option is still live, since everything else about an option's look
 * (the hover treatment, the settled dimming) follows straight from that. */
const optionButtonVariants = cva(
	"h-auto w-full justify-start gap-2.5 p-2 text-left transition-all",
	{
		variants: {
			state: {
				clickable: "cursor-pointer hover:border-primary/50 hover:bg-primary/5",
				// Not `disabled`: an answered set is a record, not a form to grey
				// out — every option dims the same amount so the set reads as
				// settled, and the checkmark is the only marker that tells the
				// pick apart from the rest.
				inactive: "pointer-events-none opacity-60",
			},
		},
	}
);

export type PresentChoicesCardProps = {
	part: UIMessage["parts"][number];
	/** Whether this is the latest, not-yet-superseded turn — controls whether
	 * these buttons (and their number-key shortcuts) are still live. */
	interactive: boolean;
	/** The option this set was answered with, if it was (see pickedChoicesIn
	 * in apps/web's message-row.tsx). */
	picked: string | null;
	onSelect: (option: string) => void;
};

/**
 * Renders the `present_choices` tool's output — the same shared `ChatCard`
 * shell every other tool call draws into (#116). The lead-in line comes from
 * the tool's own `question` argument, not a separate assistant text bubble:
 * that's what keeps this to one turn instead of a text message stacked on
 * top of a second, visually competing card (mirrors `MoodScaleButtons` in
 * apps/web/src/features/chat/message-row.tsx).
 *
 * Each option is numbered, and — while this set is live — pressing that
 * number key anywhere outside a text field is the same as clicking it, so a
 * reply is one keystroke away for anyone not using a mouse.
 *
 * A live question locks the composer (chat-client.tsx), so every real question
 * also draws `CHOICE_OPT_OUT_LABEL` as its last option — the lock is always
 * one click from releasing, and nobody can be funnelled into answering
 * something they'd rather not. An `optional` card (the synthetic greeting)
 * neither locks nor gets that row.
 *
 * Only interactive on the latest, not-yet-answered turn. Once the user picks
 * one, `picked` names it and the card stays as the record of the exchange —
 * every option dims the same amount so the whole set reads as settled, and
 * a checkmark is the only marker that tells the pick apart from the rest,
 * rather than buttons that look live but aren't.
 */
export function PresentChoicesCard({ part, interactive, picked, onSelect }: PresentChoicesCardProps) {
	const { failed, pending, output } = readToolOutput<PresentChoicesOutput>(part);
	const tool = "present_choices";
	const component = "PresentChoicesCard";

	// Computed before any early return, and the effect below is unconditional
	// (its own `if (!clickable) return` lives inside the callback) — a hook
	// can never be skipped on some renders of this component and not others,
	// or React loses track of hook order the moment `failed`/`pending` flips.
	const options = useMemo(() => output?.options ?? [], [output]);
	// What actually gets drawn: the model's own options, plus the opt-out row
	// on every real question. `rows` — not `options` — is what the number
	// badges, the keyboard shortcuts, and the picked-state check all index
	// against, so the opt-out behaves as an ordinary numbered option.
	const rows = useMemo(
		() => (output?.optional ? options : [...options, CHOICE_OPT_OUT_LABEL]),
		[options, output]
	);
	const answered = picked !== null;
	// Only the live, unanswered set invites a click (or a number key). An
	// answered one is history: the pick already went out as the next
	// message, so re-triggering it would just send it twice.
	const clickable = interactive && !answered && !pending && !failed;

	useEffect(() => {
		if (!clickable) return;
		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
			const target = event.target as HTMLElement | null;
			if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
				return;
			}
			const index = Number(event.key) - 1;
			if (Number.isInteger(index) && index >= 0 && index < rows.length) {
				onSelect(rows[index]!);
			}
		}
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [clickable, rows, onSelect]);

	if (failed) return null;
	if (!pending && options.length === 0) return null;

	if (pending) {
		return <ChatCardPending label="Preparing options…" tool={tool} component={component} />;
	}

	return (
		<ChatCard tool={tool} component={component}>
			<ChatCard.Header
				title={
					output?.question ||
					(output?.optional ? "Pick one, or write your own reply" : "Pick one to carry on")
				}
			/>
			<ChatCard.Body tool={tool} component={component}>
				<div className="flex flex-col gap-1.5">
					{rows.map((option, index) => {
						const isPicked = option === picked;
						return (
							<Button
								key={option}
								type="button"
								variant="outline"
								size="sm"
								className={optionButtonVariants({ state: clickable ? "clickable" : "inactive" })}
								aria-disabled={!clickable}
								aria-pressed={answered ? isPicked : undefined}
								aria-keyshortcuts={clickable ? String(index + 1) : undefined}
								onClick={() => clickable && onSelect(option)}
							>
								<span
									aria-hidden
									className="flex aspect-square size-6 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground transition-colors group-hover/button:bg-primary group-hover/button:text-primary-foreground"
								>
									{index + 1}
								</span>
								<span className="flex-1 group-hover/button:underline">{option}</span>
								{isPicked && <Check className="size-4 shrink-0" aria-hidden />}
							</Button>
						);
					})}
				</div>
				{clickable && (
					<p className="text-xs text-muted-foreground/70">
						{output?.optional
							? `Pick one, or write your own reply — press 1${rows.length > 1 ? `–${rows.length}` : ""} to pick one`
							: `Pick one to carry on — press 1${rows.length > 1 ? `–${rows.length}` : ""}`}
					</p>
				)}
			</ChatCard.Body>
		</ChatCard>
	);
}
