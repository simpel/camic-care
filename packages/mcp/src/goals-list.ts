import {
  DEFAULT_GOALS_LIST_LIMIT,
  MAX_GOALS_LIST_LIMIT,
  listGoals as listGoalsQuery,
  type GoalSource,
  type GoalStatus,
} from "@repo/db/queries";
import { canAccessFeature } from "@repo/billing";
import { paidUpsellMessage } from "./paid-gate";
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

export type ListGoalsResult =
  | { paid: false; message: string }
  | { paid: true; goals: GoalListItem[] };

/**
 * The user's saved goals, most recent first. Reading goals is a paid Deep
 * Analytics feature (mirrors sessions-list.ts): a free user's goals are
 * still saved silently, but browsing them here returns an upsell message
 * instead of the list.
 */
export async function listGoals(
  limit: number = DEFAULT_GOALS_LIST_LIMIT,
): Promise<ListGoalsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  if (!(await canAccessFeature(userId, "goalTracking"))) {
    return { paid: false, message: paidUpsellMessage("Reviewing your saved goals") };
  }

  const goals = await listGoalsQuery(userId, limit);

  return {
    paid: true,
    goals: goals.map((goal) => ({ ...goal, url: goalsUrl() })),
  };
}
