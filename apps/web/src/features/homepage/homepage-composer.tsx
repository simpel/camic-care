"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { stashPendingMessage } from "@/lib/pending-message";
import { SignInDialog } from "./sign-in-dialog";

// A single non-LLM, code-only assistant-styled line — the same
// ephemeral-template approach as the logged-in return landing's greeting
// (#102) — frames what this is without reintroducing the marketing prose
// that used to live below the fold here.
const GREETING =
	"I can guide you through evidence-based therapy techniques — CBT, ACT, DBT and more. What's on your mind?";

/**
 * The logged-out (and directly-visited-while-logged-in) homepage: a
 * composer-only startpage (#118) — no marketing content, which already lives
 * at /pricing and /techniques. Hitting send with no session stashes the
 * typed message and opens an inline sign-in dialog instead of navigating to
 * /sign-in; the message survives the magic-link/OAuth round trip (and
 * onboarding, if any) via `sessionStorage`, consumed once at the main
 * thread's mount (`/you/session`). A visitor who already has a session skips
 * the dialog and is sent straight there instead, same stash-and-consume path.
 *
 * When visited from a technique detail page (via ?technique=), the composer
 * is prefilled with a starter message about that technique (#121).
 */
export function HomepageComposer({
	loggedIn,
	techniqueSlug,
}: {
	loggedIn: boolean;
	techniqueSlug?: string;
}) {
	const router = useRouter();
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

	function submit() {
		const text = input.trim();
		if (!text) return;
		stashPendingMessage(text);
		setInput("");
		if (loggedIn) {
			router.push("/you/session");
			return;
		}
		setDialogOpen(true);
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			submit();
		}
	}

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-4 py-24">
			<p className="text-lg text-muted-foreground text-balance">{GREETING}</p>

			<div className="flex items-end gap-2 border-2 border-border bg-secondary p-2">
				<Textarea
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={handleKeyDown}
					placeholder="Type a message… (Enter to send, Shift+Enter for a new line)"
					className="min-h-11 flex-1 resize-none border-none bg-transparent shadow-none focus-visible:ring-0"
				/>
				<Button
					type="button"
					size="icon"
					disabled={input.trim().length === 0}
					onClick={submit}
					aria-label="Send message"
				>
					<ArrowUp />
				</Button>
			</div>

			<SignInDialog open={dialogOpen} onOpenChange={setDialogOpen} />
		</div>
	);
}
