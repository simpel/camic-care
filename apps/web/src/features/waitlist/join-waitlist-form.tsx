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
import { joinWaitlist } from "./actions";
import { waitlistSchema, type WaitlistFormValues } from "./schema";

/**
 * `variant` controls layout only, not behavior — "inline" is the homepage
 * marketing placement, "stacked" is for standard dialog/sheet flows, and
 * "integrated" is an ultra-compact single-field input with inline submit button inside right edge.
 */
export function JoinWaitlistForm({
	variant = "inline",
	size = "default",
	buttonText,
	placeholder,
	defaultEmail,
}: {
	variant?: "inline" | "stacked" | "integrated";
	size?: "default" | "xl";
	buttonText?: string;
	placeholder?: string;
	/** Prefills the email field — used when arriving here from a blocked
	 * sign-in attempt (see app/waitlist/page.tsx), which already knows the
	 * email, so the visitor isn't asked to retype it. */
	defaultEmail?: string;
}) {
	const router = useRouter();
	const [joined, setJoined] = useState(false);

	const form = useForm<WaitlistFormValues>({
		resolver: zodResolver(waitlistSchema),
		defaultValues: { email: defaultEmail ?? "" },
	});

	const pending = form.formState.isSubmitting;

	async function onSubmit(values: WaitlistFormValues) {
		const result = await joinWaitlist(values.email);
		if (result.status === "error") {
			toast.error(result.message);
			return;
		}
		if (variant === "inline") {
			router.push("/waitlist/joined");
			return;
		}
		setJoined(true);
	}

	if (joined) {
		return (
			<p className="text-accent-foreground/80 text-sm font-medium">
				You&apos;re on the list. We&apos;ll email you when it&apos;s your turn.
			</p>
		);
	}

	if (variant === "integrated") {
		return (
			<Form {...form}>
				<form onSubmit={form.handleSubmit(onSubmit)} className="relative flex w-full items-center">
					<FormField
						control={form.control}
						name="email"
						render={({ field }) => (
							<FormItem className="w-full">
								<FormControl>
									<Input
										type="email"
										placeholder={placeholder ?? "e.g. name@company.com"}
										disabled={pending}
										className="h-9 px-3 py-1 pr-24"
										{...field}
									/>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
					<Button
						type="submit"
						size="sm"
						disabled={pending}
						className="absolute right-1 top-1 bottom-1"
					>
						{pending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
						<span>{pending ? "Joining…" : (buttonText ?? "Join")}</span>
					</Button>
				</form>
			</Form>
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
									placeholder={placeholder ?? (variant === "stacked" ? "e.g. name@company.com" : "carl.jung@example.com")}
									aria-label={variant === "stacked" ? undefined : "Email"}
									disabled={pending}
									className={size === "xl" ? "h-10 px-4 py-2" : "h-9 px-3 py-1"}
									{...field}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button
					type="submit"
					size={size === "xl" ? "lg" : "default"}
					disabled={pending}
				>
					{pending ? <Loader2 className="animate-spin" /> : <Send />}
					{pending ? "Joining…" : (buttonText ?? "Join the waiting list")}
				</Button>
			</form>
		</Form>
	);
}
