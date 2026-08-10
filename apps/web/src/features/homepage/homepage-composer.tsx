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
import { AppName } from "@/src/components/app-name";
import { stashPendingMessage } from "@/lib/pending-message";
import { QuickActionCards } from "@/src/features/chat/quick-action-cards";
import { JoinWaitlistDialog } from "./join-waitlist-dialog";

gsap.registerPlugin(useGSAP);

const PREFIX_WORDS = ["Welcome", "to"];
const BODY_WORDS =
	"Whether you're feeling overwhelmed, stuck, or just need to process your day, I'm here to guide you step-by-step through proven therapeutic techniques.".split(" ");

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
	const bodyRef = useRef<HTMLHeadingElement>(null);
	const questionRef = useRef<HTMLParagraphElement>(null);
	const promptContainerRef = useRef<HTMLDivElement>(null);
	const cardsRef = useRef<HTMLDivElement>(null);

	useGSAP(
		() => {
			if (!bodyRef.current || !questionRef.current || !promptContainerRef.current) return;

			const tl = gsap.timeline();

			// 1. Fade in the body text word by word
			if (bodyRef.current.children.length > 0) {
				tl.from(Array.from(bodyRef.current.children), {
					opacity: 0,
					y: 10,
					duration: 0.4,
					stagger: 0.03,
					ease: "power2.out",
					clearProps: "opacity,transform",
				});
			}

			// 2. Fade in "What's on your mind?"
			tl.from(
				questionRef.current,
				{
					opacity: 0,
					y: 10,
					duration: 0.4,
					ease: "power2.out",
					clearProps: "opacity,transform",
				},
				"-=0.1"
			);

			// 3. Directly after text animation is done, fade in cards & prompt input
			const targetsToFade: (Element | HTMLElement)[] = [];
			if (cardsRef.current && cardsRef.current.children.length > 0) {
				targetsToFade.push(...Array.from(cardsRef.current.children));
			}
			targetsToFade.push(promptContainerRef.current);

			tl.from(targetsToFade, {
				opacity: 0,
				y: 14,
				duration: 0.5,
				stagger: 0.06,
				ease: "power2.out",
				clearProps: "opacity,transform",
			});
		},
		{ dependencies: [loggedIn] }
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
			<div className="flex flex-col gap-4">
				<div className="flex flex-col gap-3">
					<h1 ref={bodyRef} className="text-xl text-muted-foreground text-balance">
						{PREFIX_WORDS.map((word, i) => (
							<Fragment key={`pre-${i}`}>
								<span className="inline-block">{word}</span>{" "}
							</Fragment>
						))}
						<span className="inline-block">
							<AppName />.
						</span>{" "}
						{BODY_WORDS.map((word, i) => (
							<Fragment key={`body-${i}`}>
								<span className="inline-block">{word}</span>
								{i < BODY_WORDS.length - 1 ? " " : ""}
							</Fragment>
						))}
					</h1>

					<p ref={questionRef} className="text-xl font-medium text-foreground text-balance">
						What's on your mind?
					</p>
				</div>

				{loggedIn && <QuickActionCards ref={cardsRef} onAction={sendText} />}
			</div>

			<div ref={promptContainerRef} className="flex flex-col gap-4">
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
					<AppName />{" "}can make mistakes. It isn&rsquo;t a substitute for care from a
					qualified professional.
				</p>
			</div>

			<JoinWaitlistDialog open={dialogOpen} onOpenChange={setDialogOpen} />
		</div>
	);
}
