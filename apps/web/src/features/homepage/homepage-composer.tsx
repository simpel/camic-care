"use client";

import { useEffect, useState } from "react";
import {
	PromptInput,
	PromptInputBody,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	type PromptInputMessage,
} from "@repo/ui/components/ai-elements/prompt-input";
import { stashPendingMessage } from "@/lib/pending-message";
import { SignInDialog } from "./sign-in-dialog";

// A single non-LLM, code-only assistant-styled line — the same
// ephemeral-template approach as the logged-in return landing's greeting
// (#102) — frames what this is without reintroducing the marketing prose
// that used to live below the fold here.
const DEFAULT_GREETING =
	"I can guide you through evidence-based therapy techniques — CBT, ACT, DBT and more. What's on your mind?";

/**
 * The logged-out homepage: a composer-only startpage (#118) — no marketing
 * content, which already lives at /pricing and /techniques. `/` is also the
 * one persistent main thread for a signed-in visitor (#102/#114), so this
 * component only ever renders logged-out — see `app/page.tsx`. Hitting send
 * with no session stashes the typed message and opens an inline sign-in
 * dialog instead of navigating to /sign-in; the message survives the
 * magic-link/OAuth round trip (and onboarding, if any) via `sessionStorage`,
 * consumed once by `/`'s own mount effect once the visitor is back and
 * logged in.
 *
 * When visited from a technique detail page (via ?technique=), the composer
 * is prefilled with a starter message about that technique (#121).
 */
export function HomepageComposer({
	techniqueSlug,
}: {
	techniqueSlug?: string;
}) {
	const [input, setInput] = useState("");
	const [dialogOpen, setDialogOpen] = useState(false);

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

	function handleSubmit(message: PromptInputMessage) {
		const text = message.text.trim();
		if (!text) return;
		stashPendingMessage(text);
		setInput("");
		setDialogOpen(true);
	}

	return (
		<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-24">
			<p className="text-lg text-muted-foreground text-balance">{DEFAULT_GREETING}</p>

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

			<SignInDialog open={dialogOpen} onOpenChange={setDialogOpen} />
		</div>
	);
}
