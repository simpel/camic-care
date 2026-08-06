"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { joinWaitlist } from "./actions";
import { waitlistSchema, type WaitlistFormValues } from "./schema";

/**
 * `variant` controls layout only, not behavior — "inline" is the homepage
 * marketing placement (label-less, side-by-side input+button), "stacked" is
 * for embedding inside AuthGateContent's dialog/sheet flows, which want a
 * visible FormLabel and a full-width button under the input.
 *
 * `size` scales the input+button up for a page where the form is the whole
 * point (e.g. /waitlist) — "xl" beyond shadcn's own size scale (whose
 * largest, `lg`, is still a compact toolbar-scale control), so this
 * overrides height/text/padding directly via className rather than adding
 * an app-specific size to the shared primitives in packages/ui/src/shadcn
 * (never hand-edited — see packages/ui/CLAUDE.md).
 */
export function JoinWaitlistForm({
	variant = "inline",
	size = "default",
}: {
	variant?: "inline" | "stacked";
	size?: "default" | "xl";
}) {
	const router = useRouter();
	const [joined, setJoined] = useState(false);

	const form = useForm<WaitlistFormValues>({
		resolver: zodResolver(waitlistSchema),
		defaultValues: { email: "" },
	});

	const pending = form.formState.isSubmitting;

	async function onSubmit(values: WaitlistFormValues) {
		const result = await joinWaitlist(values.email);
		if (result.status === "error") {
			toast.error(result.message);
			return;
		}
		// "inline" is the standalone /waitlist page — navigate to the shared
		// confirmation page (also the /api/waitlist/join email-link's landing
		// spot). "stacked" is embedded in a Dialog/Sheet (AuthGateContent), where
		// a full navigation would be jarring mid-composer — swap the form for an
		// inline message instead, same as before.
		if (variant === "inline") {
			router.push("/waitlist/joined");
			return;
		}
		setJoined(true);
	}

	if (joined) {
		return (
			<p className="text-accent-foreground/80 text-sm">
				You&apos;re on the list — we&apos;ll email you when it&apos;s your turn.
			</p>
		);
	}

	return (
		<Form {...form}>
			<form
				onSubmit={form.handleSubmit(onSubmit)}
				className={
					variant === "stacked"
						? "flex flex-col gap-4"
						: "flex flex-col gap-3 sm:flex-row sm:items-start"
				}
			>
				<FormField
					control={form.control}
					name="email"
					render={({ field }) => (
						<FormItem
							className={
								variant === "inline" ? (size === "xl" ? "sm:max-w-sm" : "sm:max-w-xs") : undefined
							}
						>
							{variant === "stacked" && <FormLabel>Email</FormLabel>}
							<FormControl>
								<Input
									type="email"
									placeholder={variant === "stacked" ? "e.g. name@company.com" : "carl.jung@example.com"}
									aria-label={variant === "stacked" ? undefined : "Email"}
									disabled={pending}
									{...field}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button
					type="submit"
					disabled={pending}
				>
					{pending ? <Loader2 className="animate-spin" /> : <Send />}
					{pending ? "Joining…" : "Join the waiting list"}
				</Button>
			</form>
		</Form>
	);
}
