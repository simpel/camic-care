/** A pause longer than this and coming back is a new visit. */
export const VISIT_GAP_MS = 30 * 60 * 1000;

/**
 * The messages of the visit still going on, or none if it is over: the latest
 * unbroken stretch, as long as its last message is recent and the person said
 * something in it. A stretch holding only a finished session's note is not a
 * conversation to come back to.
 */
export function currentVisit<T extends { role: string; createdAt: Date }>(
	messages: readonly T[],
	now: Date
): T[] {
	let next = now.getTime();
	let start = messages.length;
	while (start > 0 && next - messages[start - 1]!.createdAt.getTime() <= VISIT_GAP_MS) {
		start -= 1;
		next = messages[start]!.createdAt.getTime();
	}
	const visit = messages.slice(start);
	return visit.some((m) => m.role === "user") ? visit : [];
}
