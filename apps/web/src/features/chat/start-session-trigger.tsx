"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Loader2, MessageSquareShare } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@repo/ui/shadcn/components/ui/button";
import { Sheet, SheetContent } from "@repo/ui/shadcn/components/ui/sheet";
import { AuthGateContent } from "@/src/features/auth/gate-content";
import { SessionSheet } from "@/src/features/chat/session-sheet";
import type { SessionStart } from "@/src/features/chat/message-row";
import { startSessionForTechnique } from "@/src/features/techniques/start-session-action";

/** apps/web/AGENTS.md save-state rule 3: one stable id per flow. */
const START_SESSION_TOAST = "start-technique-session";

type ButtonVariantProps = NonNullable<Parameters<typeof buttonVariants>[0]>;

/**
 * The one "start a session on this technique" trigger, used everywhere a
 * click should lead straight into a live session dialog rather than a
 * prefilled main-thread composer — end-of-article cards (article-cta.tsx),
 * inline technique mentions (technique-hover-card.tsx), and the technique
 * detail page's own CTA (technique-cta.tsx).
 *
 * The auth gate lives here once instead of being duplicated per call site
 * (this generalizes what technique-cta.tsx used to do on its own): a
 * logged-out click opens the waitlist/login gate (`AuthGateContent`) in a
 * `Sheet` and the session dialog is never mounted. `loginRedirectTo` is the
 * current page's own path, so a successful sign-in lands back where the
 * click happened, one more click away from the session it was already
 * offering — same as technique-cta.tsx's prior behavior.
 */
export function StartSessionTrigger({
	techniqueSlug,
	loggedIn,
	label = "Try in a session",
	icon = <MessageSquareShare />,
	size = "default",
	variant = "default",
	className,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
	label?: string;
	icon?: ReactNode;
	size?: ButtonVariantProps["size"];
	variant?: ButtonVariantProps["variant"];
	className?: string;
}) {
	const pathname = usePathname();
	const [session, setSession] = useState<SessionStart | null>(null);
	const [starting, setStarting] = useState(false);
	const [gateOpen, setGateOpen] = useState(false);

	if (!loggedIn) {
		return (
			<>
				<Button type="button" size={size} variant={variant} className={className} onClick={() => setGateOpen(true)}>
					{label}
					{icon}
				</Button>
				{/* `disablePointerDismissal`: this opens over article/technique pages,
				which are routinely taller than the viewport. Base UI's touch
				outside-press dismissal is "sloppy" — a touchstart on the backdrop
				followed by >10px of touchmove closes the sheet, indistinguishable
				from a finger trying to scroll the page behind it. Escape and the
				close button still work. */}
				<Sheet open={gateOpen} onOpenChange={setGateOpen} disablePointerDismissal>
					<SheetContent side="right" className="w-[95%] gap-0 overflow-y-auto p-0 sm:max-w-prose">
						<AuthGateContent open={gateOpen} loginRedirectTo={pathname} />
					</SheetContent>
				</Sheet>
			</>
		);
	}

	async function start() {
		if (starting) return;
		setStarting(true);
		toast.loading("Starting session…", { id: START_SESSION_TOAST });
		try {
			const result = await startSessionForTechnique(techniqueSlug);
			if (!result.ok) {
				toast.error("Couldn’t start this session", { id: START_SESSION_TOAST });
				return;
			}
			toast.success(result.session.resumed ? "Resumed session" : "Session started", {
				id: START_SESSION_TOAST,
			});
			setSession(result.session);
		} catch {
			toast.error("Couldn’t start this session", { id: START_SESSION_TOAST });
		} finally {
			setStarting(false);
		}
	}

	return (
		<>
			<Button type="button" size={size} variant={variant} className={className} disabled={starting} onClick={start}>
				{label}
				{starting ? <Loader2 className="animate-spin" /> : icon}
			</Button>
			{session && <SessionSheet session={session} onDismiss={() => setSession(null)} />}
		</>
	);
}
