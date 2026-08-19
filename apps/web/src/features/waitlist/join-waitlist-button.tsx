"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { joinWaitlistAsCurrentUser } from "./actions";

/**
 * The signed-in counterpart to `JoinWaitlistForm` — same action, no email
 * field, because the session already carries the address. Shown on /waitlist
 * to an authenticated account that hasn't been invited yet.
 *
 * Sits outside the toast-on-every-write pattern for the same reason the auth
 * forms do (apps/web/AGENTS.md): success ends in a redirect to
 * /waitlist/joined, so the new page *is* the success state and there's no
 * saved value left on screen to confirm. The pending spinner and the error
 * toast still apply.
 */
export function JoinWaitlistButton({ email }: { email: string }) {
	const router = useRouter();
	// Never reset on success: the button stays busy through the navigation,
	// since the pending state ends with the page rather than with the action
	// resolving.
	const [pending, setPending] = useState(false);

	async function onJoin() {
		setPending(true);
		const result = await joinWaitlistAsCurrentUser();
		if (result.status === "error") {
			setPending(false);
			toast.error(result.message);
			return;
		}
		router.push("/waitlist/joined");
	}

	return (
		<div className="flex flex-col items-center gap-3">
			<Button type="button" size="lg" onClick={onJoin} disabled={pending}>
				{pending ? <Loader2 className="animate-spin" /> : <Send />}
				Join the waiting list
			</Button>
			<p className="text-sm text-muted-foreground">
				We&apos;ll use <span className="text-foreground">{email}</span>.
			</p>
		</div>
	);
}
