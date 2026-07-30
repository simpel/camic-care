"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw } from "lucide-react";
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
import { reseedTechniques } from "./actions";

/**
 * Confirm-then-run control for `reseedTechniques` — a bulk overwrite of
 * every technique's content from the seed file, so it's gated behind an
 * explicit confirmation rather than a single accidental click (unlike the
 * per-row user actions on /admin/users, this has no per-item undo).
 */
export function ReseedButton() {
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [isPending, startTransition] = useTransition();

	function handleConfirm() {
		startTransition(async () => {
			toast.loading("Reseeding techniques…", { id: "reseed-techniques" });
			try {
				await reseedTechniques();
				toast.success("Techniques reseeded from the seed file.", { id: "reseed-techniques" });
			} catch (error) {
				toast.error(error instanceof Error ? error.message : "Failed to reseed techniques.", {
					id: "reseed-techniques",
				});
			}
		});
	}

	return (
		<>
			<Button
				type="button"
				variant="outline"
				disabled={isPending}
				onClick={() => setConfirmOpen(true)}
			>
				{isPending ? <Loader2 className="animate-spin" /> : <RotateCcw />}
				Reseed techniques
			</Button>

			<AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Overwrite all techniques?</AlertDialogTitle>
						<AlertDialogDescription>
							This re-applies the seed file to every technique — name, prompt, indications,
							contraindications, trigger examples, and all consumer-facing copy — and replaces
							each technique&rsquo;s variables. Any manual edits made here in the admin UI will be
							lost. Users, check-ins, and chat history are not affected.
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
							Overwrite
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
