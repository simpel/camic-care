import Link from "next/link";
import { Lock } from "lucide-react";
import { prisma } from "@repo/db";
import { countUnifiedSessions, resolveProfileId } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { PAID_PLAN_NAME, PAID_PLAN_PRICE_USD } from "@/lib/pricing";

const GENERIC_PITCH =
	`Sessions, in-app chat, and AI insights are part of ${PAID_PLAN_NAME}. Upgrade to start ` +
	"a session and get real analysis of your patterns and progress.";

/**
 * Shown in the left column of the /you dashboard grid, in the slot
 * RecentSessions occupies for paid users. Visual language matches
 * LockedInsightCard (apps/web/app/you/insights/locked-insight-card.tsx): a
 * blurred static preview behind a lock + upgrade CTA, no session data ever
 * fetched or rendered for real.
 *
 * Reads the same activity counts the old free-tier teaser used to compute
 * (mood check-ins, technique usages, unified sessions) so the pitch stays
 * personalized instead of generic — that logic moved here when the teaser
 * was deleted in favor of the check-in widget being the free /you page's
 * primary content (Phase 1).
 */
export async function LockedSessionsCard({ userId }: { userId: string }) {
	const profileId = await resolveProfileId(userId);
	const [checkinCount, techniqueUsageCount, sessionCount] = await Promise.all([
		prisma.moodCheckin.count({ where: { profileId } }),
		prisma.techniqueUsage.count({ where: { profileId } }),
		countUnifiedSessions(userId),
	]);

	const hasActivity = checkinCount > 0 || techniqueUsageCount > 0 || sessionCount > 0;

	const pitch = hasActivity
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
				`— upgrade to ${PAID_PLAN_NAME} and I'll turn that into real insights, plus full ` +
					"session history and in-app chat.",
			].join(" ")
		: GENERIC_PITCH;

	return (
		<Card>
			<CardHeader>
				<CardDescription>Sessions</CardDescription>
				<CardTitle className="text-xl">Recent sessions</CardTitle>
			</CardHeader>
			{/* Layering, deliberately this way round: the blurred skeleton is the
			    absolutely-positioned layer and the real pitch sits in normal
			    flow, so the card is always exactly as tall as the pitch needs.
			    Doing it the other way (skeleton in flow, pitch absolute) clipped
			    the lock icon off the top and the button off the bottom whenever
			    the pitch was taller than the fake rows behind it. The header
			    also stays outside this box, so it can't sit behind the scrim
			    and collide with the centered text. */}
			<CardContent className="relative overflow-hidden">
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 flex select-none flex-col gap-4 p-6 opacity-60 blur-[3px]"
				>
					{[0, 1, 2, 3].map((i) => (
						<div key={i} className="flex items-baseline justify-between gap-4">
							<div className="h-3 w-1/2 bg-muted" />
							<div className="h-3 w-12 bg-muted" />
						</div>
					))}
				</div>
				<div className="pointer-events-none absolute inset-0 bg-background/85" aria-hidden />
				<div className="relative flex flex-col items-center gap-3 py-2 text-center">
					<Lock className="size-6 text-muted-foreground" aria-hidden />
					<p className="max-w-xs text-sm text-balance">{pitch}</p>
					<Button size="sm" render={<Link href="/pricing" />} nativeButton={false}>
						Upgrade to {PAID_PLAN_NAME} — ${PAID_PLAN_PRICE_USD}/mo
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}
