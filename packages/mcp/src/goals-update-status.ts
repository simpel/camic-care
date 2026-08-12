import {
	updateGoalStatus as updateGoalStatusQuery,
	type GoalSource,
	type GoalStatus,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { goalsUrl } from "./site-url";

export type { GoalStatus };

export type UpdatedGoal = {
	id: string;
	label: string;
	status: GoalStatus;
	source: GoalSource;
	firstMentioned: Date;
	lastMentioned: Date;
	createdAt: Date;
	url: string;
};

export type UpdateGoalStatusResult =
	| { status: "unauthenticated" }
	| { status: "not_found" }
	| { status: "ok"; goal: UpdatedGoal };

/**
 * Update a goal's status, scoped to the caller via `updateGoalStatus`'s
 * ownership check (mirrors `getSession`'s discriminated result — "not
 * found" and "unauthenticated" need different messages upstream).
 */
export async function updateGoalStatus({
	id,
	status,
}: {
	id: string;
	status: GoalStatus;
}): Promise<UpdateGoalStatusResult> {
	const userId = requestContext.getStore()?.userId;
	if (!userId) return { status: "unauthenticated" };

	const updated = await updateGoalStatusQuery(userId, id, status);
	if (!updated) return { status: "not_found" };

	return { status: "ok", goal: { ...updated, url: goalsUrl() } };
}
