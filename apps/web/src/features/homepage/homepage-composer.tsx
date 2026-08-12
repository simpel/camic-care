"use client";

import { Fragment, useRef, useState } from "react";
import Link from "next/link";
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
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { AppName } from "@/src/components/app-name";
import { stashPendingMessage } from "@/lib/pending-message";
import { stashPendingDirectAction } from "@/lib/pending-direct-action";
import { QuickActionCards, type QUICK_ACTIONS } from "@/src/features/chat/quick-action-cards";
import { JoinWaitlistDialog } from "./join-waitlist-dialog";
import { ArrowRight } from "lucide-react";

gsap.registerPlugin(useGSAP);

const PREFIX_WORDS = ["Welcome", "to"];
const BODY_WORDS =
	"Whether you're feeling overwhelmed, stuck, or just need to process your day, I'm here to guide you step-by-step through proven therapeutic techniques.".split(" ");

export function HomepageComposer({
	loggedIn = false,
}: {
	loggedIn?: boolean;
}) {
	const router = useRouter();
	const [input, setInput] = useState("");
	const [dialogOpen, setDialogOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const bodyRef = useRef<HTMLHeadingElement>(null);
	const questionRef = useRef<HTMLParagraphElement>(null);
	const promptContainerRef = useRef<HTMLDivElement>(null);
	const cardsRef = useRef<HTMLDivElement>(null);

	useGSAP(
		() => {
			const root = rootRef.current;
			if (!root || !bodyRef.current || !questionRef.current || !promptContainerRef.current) return;

			const words = Array.from(bodyRef.current.children);
			const cards = cardsRef.current ? Array.from(cardsRef.current.children) : [];

			// Hands the intro's targets back to normal CSS: while the root is
			// `pending`, globals.css keeps every `.gsap-intro-item` at opacity 0
			// so the server-rendered markup can't paint at full opacity for a
			// frame before this effect runs (the flash of content) — a plain
			// `gsap.from()` fires too late to prevent that on its own.
			const reveal = () => {
				root.dataset.gsapIntro = "done";
			};

			if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
				reveal();
				return;
			}

			// Restate the hidden state inline *before* dropping the class, so
			// the handoff happens within this one layout effect — the browser
			// never paints a frame with the elements visible-but-unanimated.
			gsap.set([...words, questionRef.current], { opacity: 0, y: 10 });
			gsap.set([...cards, promptContainerRef.current], { opacity: 0, y: 14 });
			reveal();

			const tl = gsap.timeline();

			// 1. Fade in the body text word by word
			if (words.length > 0) {
				tl.to(words, {
					opacity: 1,
					y: 0,
					duration: 0.4,
					stagger: 0.03,
					ease: "power2.out",
					clearProps: "opacity,transform",
				});
			}

			// 2. Fade in "What's on your mind?"
			tl.to(
				questionRef.current,
				{
					opacity: 1,
					y: 0,
					duration: 0.4,
					ease: "power2.out",
					clearProps: "opacity,transform",
				},
				"-=0.1"
			);

			// 3. Directly after text animation is done, fade in cards & prompt input
			tl.to([...cards, promptContainerRef.current], {
				opacity: 1,
				y: 0,
				duration: 0.5,
				stagger: 0.06,
				ease: "power2.out",
				clearProps: "opacity,transform",
			});
		},
		{ scope: rootRef, dependencies: [loggedIn] }
	);

	function sendText(text: string, hidden = false) {
		const trimmed = text.trim();
		if (!trimmed) return;
		stashPendingMessage({ text: trimmed, hidden });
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

	// A quick-action card's `direct` action (see quick-action-cards.tsx) is
	// stashed the same way sendText stashes typed text — `/you` doesn't exist
	// yet here, so there's no live thread to render the tool card into until
	// after the navigation. Only reachable while logged in (the cards render
	// only then, below), so unlike sendText there's no sign-in dialog branch.
	// A card without `direct` (Suggest a technique) still needs the model, so
	// it goes through sendText too — but `hidden: true`, since the card's
	// canned message ("Suggest a technique") isn't something the user typed
	// and shouldn't render as if they had.
	function runQuickAction(action: (typeof QUICK_ACTIONS)[number]) {
		if (!action.direct) {
			sendText(action.message, true);
			return;
		}
		stashPendingDirectAction(action.direct);
		router.push("/you");
	}

	return (
		// `svh`, not `vh` — see the note in app/page.tsx: `vh` is mobile
		// Safari's toolbars-collapsed height, which parked the composer behind
		// the browser's bottom bar. The bottom padding adds the home-indicator
		// inset on top of its own spacing, for any surface rendered edge-to-edge.
		<div
			ref={rootRef}
			data-gsap-intro="pending"
			className="mx-auto flex min-h-[80svh] w-full flex-1 container-narrow flex-col justify-between gap-6 px-4 pt-[5.5rem] pb-[calc(3rem+env(safe-area-inset-bottom))] sm:justify-center sm:py-24"
		>
			<div className="flex flex-col gap-4">
				<div className="flex flex-col gap-3">
					<h1 ref={bodyRef} className="gsap-intro-item text-xl text-muted-foreground text-balance">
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

					<p ref={questionRef} className="gsap-intro-item text-xl font-medium text-foreground text-balance">
						What's on your mind?
					</p>
				</div>

				{loggedIn && (
					<QuickActionCards ref={cardsRef} onAction={runQuickAction} className="gsap-intro-item" />
				)}
			</div>

			<div ref={promptContainerRef} className="gsap-intro-item flex flex-col gap-4">
				<PromptInput onSubmit={handleSubmit}>
					<PromptInputBody>
						<PromptInputTextarea
							value={input}
							onChange={(e) => setInput(e.target.value)}
							placeholder="Tell me what's on your mind…"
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
					<AppName />{" "}can make mistakes. It isn&apos;t a substitute for care from a
					qualified professional.
				</p>
				<div className="flex flex-col gap-6 items-center mt-4">
					<div className="flex gap-3 items-center justify-center flex-wrap">

						<Button   variant={"outline"} size={"lg"} render={ <Link href="/library/techniques"/>}>
							Our thereputic techniques
							<ArrowRight />
						</Button>
												<Button   variant={"outline"} size={"lg"} render={ <Link href="/about"/>}>
							About Camic Health
							

						</Button>
																		<Button   variant={"outline"} size={"lg"} render={ <Link href="/privacy"/>}>
							Privacy
							

						</Button>
					</div>
				</div>


			</div>

			<JoinWaitlistDialog open={dialogOpen} onOpenChange={setDialogOpen} />
		</div>
	);
}
