import {
  DEFAULT_GOALS_LIST_LIMIT,
  MAX_GOALS_LIST_LIMIT,
  listGoals as listGoalsQuery,
  type GoalSource,
  type GoalStatus,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { goalsUrl } from "./site-url";

export { DEFAULT_GOALS_LIST_LIMIT, MAX_GOALS_LIST_LIMIT };

export type GoalListItem = {
  id: string;
  label: string;
  status: GoalStatus;
  source: GoalSource;
  firstMentioned: Date;
  lastMentioned: Date;
  createdAt: Date;
  url: string;
};

export type ListGoalsResult = { paid: true; goals: GoalListItem[] };

/**
 * The user's saved goals, most recent first.
 */
export async function listGoals(
  limit: number = DEFAULT_GOALS_LIST_LIMIT,
): Promise<ListGoalsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const goals = await listGoalsQuery(userId, limit);

  return {
    paid: true,
    goals: goals.map((goal) => ({ ...goal, url: goalsUrl() })),
  };
}
