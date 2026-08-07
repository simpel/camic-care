"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
	PromptInput,
	PromptInputBody,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	type PromptInputMessage,
} from "@repo/ui/components/ai-elements/prompt-input";
import { APP_NAME } from "@/lib/app-name";
import { stashPendingMessage } from "@/lib/pending-message";
import { QuickActionCards } from "@/src/features/chat/quick-action-cards";
import { JoinWaitlistDialog } from "./join-waitlist-dialog";

gsap.registerPlugin(useGSAP);

// A single non-LLM, code-only assistant-styled line — the same
// ephemeral-template approach as the old return landing's greeting (#102) —
// frames what this is without reintroducing the marketing prose that used
// to live below the fold here.
const DEFAULT_GREETING =
	"I can guide you through evidence-based therapy techniques — CBT, ACT, DBT and more. What's on your mind?";
const GREETING_WORDS = DEFAULT_GREETING.split(" ");

/**
 * The start-a-visit landing (#118, later split into `/`/`/you`/`/history`):
 * a composer-only startpage — no marketing content, which already lives at
 * /techniques. Shared by logged-in and logged-out visitors
 * alike (`app/page.tsx` is a pure landing now, never the live thread) — the
 * only difference is what happens on submit:
 *
 * - Logged out: stashes the typed message and opens an inline join-waitlist
 *   dialog (`JoinWaitlistDialog`) instead of navigating to /waitlist —
 *   pre-launch, the product stays gated (see proxy.ts), so this echoes that
 *   gate rather than a bare sign-in form. The dialog also offers an
 *   invite-code and a login view for the two groups who shouldn't be asked
 *   to join. The message survives the magic-link/OAuth/invite round trip
 *   (and onboarding, if any) via `sessionStorage`, consumed once by `/you`'s
 *   own mount effect once the visitor is back and logged in.
 * - Logged in: stashes the message and navigates straight to `/you`, no
 *   dialog — `/you`'s mount effect sends it the same way.
 *
 * When visited from a technique detail page (via ?technique=), the composer
 * is prefilled with a starter message about that technique (#121).
 */
export function HomepageComposer({
	loggedIn = false,
	techniqueSlug,
}: {
	loggedIn?: boolean;
	techniqueSlug?: string;
}) {
	const router = useRouter();
	const [input, setInput] = useState("");
	const [dialogOpen, setDialogOpen] = useState(false);
	const greetingRef = useRef<HTMLParagraphElement>(null);

	useGSAP(
		() => {
			if (!greetingRef.current) return;
			gsap.from(greetingRef.current.children, {
				opacity: 0,
				y: 12,
				duration: 0.8,
				stagger: 0.14,
				ease: "power2.out",
			});
		},
		{ scope: greetingRef }
	);

	useEffect(() => {
		if (!techniqueSlug) {
			return;
		}

		(async () => {
			try {
				const response = await fetch(
					`/api/techniques/${encodeURIComponent(techniqueSlug)}`
				);
				if (response.ok) {
					const data = (await response.json()) as {
						name: string;
					};
					setInput(`I'd like to try the ${data.name} technique.`);
				}
			} catch {
				// Silently fail — if the API call fails, fall back to empty composer
			}
		})();
	}, [techniqueSlug]);

	// Shared by the composer's own submit and a quick-action card tap — both
	// are "the visitor committed to a message", just spelled differently: one
	// types it, the other picks a preset. Either way the message is stashed
	// (see the component doc comment) — logged in, that's immediately
	// followed by a navigation to `/you`; logged out, sign-in opens first and
	// `/you` only follows once that completes. Deliberately doesn't touch the
	// startpage UI itself when logged out — dismissing the dialog without
	// signing in must land back on the exact same startpage, not a
	// conversation view that never had a real session behind it.
	function sendText(text: string) {
		const trimmed = text.trim();
		if (!trimmed) return;
		stashPendingMessage(trimmed);
		setInput("");
		if (loggedIn) {
			router.push("/you");
			return;
		}
		setDialogOpen(true);
	}

	function handleSubmit(message: PromptInputMessage) {
		sendText(message.text);
	}

	return (
		<div className="mx-auto flex min-h-[80vh] w-full flex-1 container-narrow flex-col justify-between gap-6 px-4 pt-[5.5rem] pb-12 sm:justify-center sm:py-24">
			<p ref={greetingRef} className="text-xl text-muted-foreground text-balance">
				{GREETING_WORDS.map((word, i) => (
					<Fragment key={i}>
						<span className="inline-block">{word}</span>
						{i < GREETING_WORDS.length - 1 ? " " : ""}
					</Fragment>
				))}
			</p>

			<div className="flex flex-col gap-6">
				<QuickActionCards onAction={sendText} />

				<PromptInput onSubmit={handleSubmit}>
					<PromptInputBody>
						<PromptInputTextarea
							value={input}
							onChange={(e) => setInput(e.target.value)}
							placeholder="Type a message… (Enter to send, Shift+Enter for a new line)"
						/>
					</PromptInputBody>
					<PromptInputFooter className="justify-end">
						<PromptInputSubmit
							disabled={input.trim().length === 0}
							aria-label="Send message"
						/>
					</PromptInputFooter>
				</PromptInput>
				<p className="text-center text-xs text-muted-foreground">
					{APP_NAME}{" "}AI and can make mistakes. It isn&rsquo;t a substitute for care from a
					qualified professional.
				</p>
			</div>

			<JoinWaitlistDialog open={dialogOpen} onOpenChange={setDialogOpen} />
		</div>
	);
}
