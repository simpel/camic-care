"use client";

import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/shadcn/components/ui/dialog";
import { Persona } from "@repo/ui/components/ai-elements/persona";
import { SignInForm } from "@/src/features/sign-in/sign-in-form";
import { WordMark } from "@repo/ui/components/word-mark";
import { APP_NAME } from "@/lib/app-name";

const PITCH_CHECKLIST = [
	"Guided CBT, ACT and DBT techniques",
	"Mood check-ins with trends over time",
	"Private — nothing shared, ever",
];

/**
 * Hitting send on the logged-out homepage composer with no session opens
 * this dialog over the startpage (#118) rather than navigating to
 * `/sign-in` — the composer/greeting dim behind it, and the typed message
 * (already stashed in `sessionStorage` by the caller before this opens) is
 * waiting to be replayed once sign-in completes. Wraps `SignInForm`'s
 * `dialog` variant, which reuses the exact same magic-link + Google logic
 * as the standalone `/sign-in` page. Split-panel layout with a "why sign in"
 * pitch won out over a bare form in a prototype (see the
 * `prototype/sign-in-dialog-variants` branch for the other two options).
 */
export function SignInDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="overflow-hidden p-0 sm:container-standard">
				<div className="grid grid-cols-1 sm:grid-cols-2">
					<div className="flex flex-col gap-4 bg-secondary p-6">
						<WordMark>{APP_NAME}</WordMark>
						<div className="flex flex-col gap-1">
							<h2 className="text-lg font-medium text-foreground">
								Pick up right where you left it
							</h2>
							<p className="text-sm text-muted-foreground">
								One sign-in and your message is waiting on the other side.
							</p>
						</div>
						<ul className="flex flex-col gap-2">
							{PITCH_CHECKLIST.map((line) => (
								<li key={line} className="flex items-start gap-2 text-sm text-muted-foreground">
									<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-foreground" />
									{line}
								</li>
							))}
						</ul>
					</div>
					<div className="flex flex-col gap-8 p-6">
						<DialogHeader className="items-start">
							<DialogTitle>Sign in to continue</DialogTitle>
						</DialogHeader>
						<Suspense>
							<SignInForm variant="dialog" />
						</Suspense>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
