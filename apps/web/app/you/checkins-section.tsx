import { listRecentCheckins } from "@repo/db/queries";
import { MAX_MOOD_RATING } from "@repo/db/constants";
import { CheckinsChart } from "./checkins-chart";

/** Right column of the /you dashboard grid: the mood check-in graph. Shown
 * for both free and paid users — check-ins are the free habit loop, so
 * there's no reason to hide a user's own history from them. Moved out of
 * dashboard-grid.tsx (Phase 1) so it can render for free users too, next to
 * the paid-only RecentSessions/LockedSessionsCard slot. */
export async function CheckinsSection({ userId }: { userId: string }) {
	const checkins = await listRecentCheckins(userId);
	const latest = checkins[0];

	return (
		<section className="flex flex-col gap-4">
			<h2 className="text-2xl font-semibold">Recent check-ins</h2>
			{checkins.length === 0 ? (
				<p className="text-muted-foreground text-balance">
					No check-ins yet — use the check-in above to log how you&rsquo;re doing.
				</p>
			) : checkins.length === 1 && latest ? (
				// A line chart of one point is a single dot floating in empty
				// space — which is exactly what a brand-new user sees right
				// after their first check-in. Say something instead, and start
				// plotting once there's an actual trend to draw.
				<p className="text-muted-foreground text-balance">
					First check-in logged — {latest.rating}/{MAX_MOOD_RATING}. Check in again and a trend
					line will start to appear here.
				</p>
			) : (
				<CheckinsChart
					data={[...checkins].reverse().map((c) => ({
						id: c.id,
						date: c.createdAt.toISOString(),
						rating: c.rating,
						note: c.note,
					}))}
				/>
			)}
		</section>
	);
}
