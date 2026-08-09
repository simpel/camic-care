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

const DEFAULT_GREETING =
	"I can guide you through evidence-based therapy techniques — CBT, ACT, DBT and more. What's on your mind?";
const GREETING_WORDS = DEFAULT_GREETING.split(" ");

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
