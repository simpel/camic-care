"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { AppName } from "@/src/components/app-name";
import { stashPendingMessage } from "@/lib/pending-message";
import { ChatComposer } from "@/src/features/chat/chat-composer";
import { JoinWaitlistDialog } from "./join-waitlist-dialog";

gsap.registerPlugin(useGSAP);

const PREFIX_WORDS = ["Welcome", "to"];
const BODY_WORDS =
	"Whether you're feeling overwhelmed, stuck, or just need to process your day, I'm here to guide you step-by-step through proven therapeutic techniques.".split(" ");

/** The landing page's first screen. Signed-in visitors never see it. */
export function HomepageComposer() {
	const [dialogOpen, setDialogOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const questionRef = useRef<HTMLParagraphElement>(null);
	const promptContainerRef = useRef<HTMLDivElement>(null);

	useGSAP(
		() => {
			const root = rootRef.current;
			if (!root || !questionRef.current || !promptContainerRef.current) return;

			// Hands the intro's targets back to normal CSS: while the root is
			// `pending`, globals.css keeps every `.gsap-intro-item` at opacity 0
			// so the server-rendered markup can't paint at full opacity for a
			// frame before this effect runs (the flash of content) — a plain
			// `gsap.from()` fires too late to prevent that on its own. The H1
			// (the page's LCP element) is deliberately not a `.gsap-intro-item`
			// — gating it behind hydration + an animation added seconds to LCP
			// under real-world CPU/network conditions, so it always paints
			// immediately instead.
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
			gsap.set(questionRef.current, { opacity: 0, y: 10 });
			gsap.set(promptContainerRef.current, { opacity: 0, y: 14 });
			reveal();

			const tl = gsap.timeline();

			// 1. Fade in "What's on your mind?"
			tl.to(questionRef.current, {
				opacity: 1,
				y: 0,
				duration: 0.4,
				ease: "power2.out",
				clearProps: "opacity,transform",
			});

			// 2. Directly after, fade in the prompt input
			tl.to(promptContainerRef.current, {
				opacity: 1,
				y: 0,
				duration: 0.5,
				ease: "power2.out",
				clearProps: "opacity,transform",
			});
		},
		{ scope: rootRef }
	);

	// Kept for after they sign in, when the main chat picks it up.
	function handleSend(text: string) {
		stashPendingMessage(text);
		setDialogOpen(true);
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
					{/* Capped at the prose measure even though the composer below it
					    spans the full `container-narrow` — this is a sentence of body
					    copy, and 896px of it is well past a comfortable line length.
					    The word-by-word GSAP reveal targets the spans, not the line
					    boxes, so the rewrap doesn't affect it. */}
					<h1 className="max-w-prose text-xl text-muted-foreground text-balance">
						{PREFIX_WORDS.join(" ")} <AppName />. {BODY_WORDS.join(" ")}
					</h1>

					<p ref={questionRef} className="gsap-intro-item text-xl font-medium text-foreground text-balance">
						What&rsquo;s on your mind?
					</p>
				</div>
			</div>

			<div ref={promptContainerRef} className="gsap-intro-item flex flex-col gap-4">
				<ChatComposer onSend={handleSend} />
				<div className="flex flex-col gap-6 items-center mt-4">
					<div className="flex gap-3 items-center justify-center flex-wrap">

						<Button   variant={"outline"} size={"lg"} render={ <Link href="/library/techniques"/>}>
							Our thereputic techniques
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
