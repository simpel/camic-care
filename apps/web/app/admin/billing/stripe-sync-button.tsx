"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";
import { syncStripeCatalog } from "./actions";

/**
 * Confirm-then-run control for `syncStripeCatalog` — gated behind an
 * explicit confirmation because it mutates the live Stripe account this
 * environment is wired to (see packages/billing/CLAUDE.md on the
 * sandbox/live split). Idempotent on an already-configured account: the
 * underlying `setupStripeCatalog()` matches existing objects by lookup
 * key/metadata and only creates what's missing, so re-running it to pick up
 * a plan rename is safe. Renders the returned log lines so a run's actual
 * effect (created vs. reused vs. renamed) is visible, not just a toast.
 */
export function StripeSyncButton() {
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [isPending, startTransition] = useTransition();
	const [log, setLog] = useState<string[] | null>(null);

	function handleConfirm() {
		startTransition(async () => {
			toast.loading("Syncing Stripe catalog…", { id: "stripe-sync" });
			try {
				const result = await syncStripeCatalog();
				setLog(result.log);
				toast.success("Stripe catalog is in sync.", { id: "stripe-sync" });
			} catch (error) {
				toast.error(error instanceof Error ? error.message : "Failed to sync Stripe catalog.", {
					id: "stripe-sync",
				});
			}
		});
	}

	return (
		<div className="flex flex-col items-start gap-3">
			<Button
				type="button"
				variant="outline"
				disabled={isPending}
				onClick={() => setConfirmOpen(true)}
			>
				{isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
				Sync Stripe catalog
			</Button>

			{log && (
				<pre className="w-full max-w-2xl overflow-x-auto border-2 border-border bg-secondary p-3 text-xs leading-relaxed text-muted-foreground">
					{log.join("\n")}
				</pre>
			)}

			<AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Sync the Stripe product catalog?</AlertDialogTitle>
						<AlertDialogDescription>
							Runs the same setup as the `setup:stripe` script against this
							environment&rsquo;s Stripe account: finds or creates the billing
							meter, product, and prices, and renames the product to match the
							current plan name if it&rsquo;s drifted. Safe to re-run on an
							already-configured account &mdash; existing prices are matched by
							lookup key and left untouched. If a price&rsquo;s amount or token
							allowance no longer matches the code, this fails loudly instead of
							silently creating a duplicate.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								setConfirmOpen(false);
								handleConfirm();
							}}
						>
							Run sync
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
