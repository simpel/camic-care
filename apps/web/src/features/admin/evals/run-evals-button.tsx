"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Play } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const RUN_EVALS_TOAST = "run-evals";

type RunSummary = {
	runId: string;
	modelId: string;
	totalCases: number;
	passedCases: number;
	failedCases: number;
	erroredCases: number;
};

/**
 * Primary action on /admin/evals — runs the full chat-guardrails suite
 * (evals/) against whatever model `chat_eval` currently resolves to, via
 * `POST /api/admin/evals/run`. Mirrors `SyncModelsButton`'s toast/refresh
 * pattern, but this is a genuinely slow action (a real model call per turn,
 * ~17 turns across every case today) — the loading toast says so rather
 * than reading like the near-instant catalog sync it's modeled on.
 */
export function RunEvalsButton() {
	const router = useRouter();
	const [running, setRunning] = useState(false);

	async function handleRun() {
		setRunning(true);
		toast.loading("Running eval suite — this makes real model calls and can take a minute…", {
			id: RUN_EVALS_TOAST,
		});
		try {
			const response = await fetch("/api/admin/evals/run", { method: "POST" });
			const body = await response.json();
			if (!response.ok) throw new Error(body?.error ?? "Failed to run evals");
			const summary = body as RunSummary;
			const allPassed = summary.failedCases === 0 && summary.erroredCases === 0;
			if (allPassed) {
				toast.success(`${summary.passedCases}/${summary.totalCases} cases passed.`, {
					id: RUN_EVALS_TOAST,
				});
			} else {
				toast.error(
					`${summary.passedCases}/${summary.totalCases} passed — ${summary.failedCases} failed, ${summary.erroredCases} errored.`,
					{ id: RUN_EVALS_TOAST },
				);
			}
			router.push(`/admin/evals/${summary.runId}`);
			router.refresh();
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Failed to run evals", {
				id: RUN_EVALS_TOAST,
			});
		} finally {
			setRunning(false);
		}
	}

	return (
		<Button onClick={handleRun} disabled={running}>
			{running ? <Loader2 className="animate-spin" /> : <Play />}
			{running ? "Running…" : "Run evals"}
		</Button>
	);
}
