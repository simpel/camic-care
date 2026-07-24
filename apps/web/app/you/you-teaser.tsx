import Link from "next/link";
import { Lock } from "lucide-react";
import { prisma } from "@repo/db";
import { countUnifiedSessions, resolveProfileId } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { PAID_PLAN_NAME, PAID_PLAN_PRICE_USD } from "@/lib/pricing";

const GENERIC_TEASER =
	"Talk things through right here, and I'll remember your sessions, techniques, and " +
	`check-ins as we go. Upgrade to ${PAID_PLAN_NAME} to unlock in-app chat, mood trends, ` +
	"and AI insight into your patterns and progress.";

/**
 * Shown in place of the live chat on /you for free/anonymous users. Chat and
 * deep insights are both paid-tier features (`inAppChat`/`deepInsights` in
 * @repo/billing's feature registry) — this reads the user's own already
 * -recorded activity (counts only, no LLM, no gating needed since the write
 * side is ungated) to make the upgrade pitch concrete rather than generic.
 */
export async function YouTeaser({ userId }: { userId: string }) {
	const profileId = await resolveProfileId(userId);
	const [checkinCount, techniqueUsageCount, sessionCount] = await Promise.all([
		prisma.moodCheckin.count({ where: { profileId } }),
		prisma.techniqueUsage.count({ where: { profileId } }),
		countUnifiedSessions(userId),
	]);

	const hasActivity = checkinCount > 0 || techniqueUsageCount > 0 || sessionCount > 0;

	const teaserText = hasActivity
		? [
				"You've already logged",
				[
					checkinCount > 0 && `${checkinCount} mood check-in${checkinCount === 1 ? "" : "s"}`,
					techniqueUsageCount > 0 &&
						`${techniqueUsageCount} technique${techniqueUsageCount === 1 ? "" : "s"} used`,
					sessionCount > 0 && `${sessionCount} session${sessionCount === 1 ? "" : "s"}`,
				]
					.filter(Boolean)
					.join(", "),
				`— upgrade to ${PAID_PLAN_NAME} and I'll turn that into real insights: mood ` +
					"trends, what's actually helping, and patterns in when things get hard.",
			].join(" ")
		: GENERIC_TEASER;

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4">
			<div className="flex flex-1 flex-col gap-4 overflow-y-auto py-8">
				<div className="flex justify-start">
					<div className="flex max-w-[85%] flex-col gap-1.5 border-2 border-border bg-secondary px-4 py-3 sm:max-w-[75%]">
						<p className="whitespace-pre-wrap text-balance">{teaserText}</p>
					</div>
				</div>
			</div>

			<div className="mb-4 flex items-center gap-2 border-2 border-primary bg-primary/5 px-4 py-3 text-sm">
				<Lock className="size-4 shrink-0 text-primary" aria-hidden />
				<p>
					Chat is part of {PAID_PLAN_NAME} for ${PAID_PLAN_PRICE_USD}/month.{" "}
					<Link href="/pricing" className="underline hover:no-underline">
						See plans
					</Link>
					.
				</p>
			</div>

			<div className="flex items-end gap-2 border-2 border-border bg-secondary/50 p-2">
				<Textarea
					disabled
					placeholder="Upgrade to start chatting…"
					className="min-h-11 flex-1 resize-none border-none bg-transparent shadow-none focus-visible:ring-0"
				/>
				<Button render={<Link href="/pricing" />} nativeButton={false}>
					Upgrade
				</Button>
			</div>
		</div>
	);
}
