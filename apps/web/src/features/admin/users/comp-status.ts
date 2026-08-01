import { PAID_STATUSES, getStripe, isCompSubscription } from "@repo/billing";

/**
 * Whether each paid profile's subscription is actually an admin comp,
 * checked against Stripe (never derived from the local DB — `Subscription`
 * carries no local "this is a comp" flag, see @repo/billing's
 * `isCompSubscription`). Shared by every admin surface that renders
 * `UsersTable`'s "revoke free access" action, so none of them can regress
 * back to offering that action for a real paying subscriber.
 *
 * Only fetches Stripe for profiles that are actually paid — an unpaid
 * profile can't possibly be a comp.
 */
export async function getCompStatusByProfileId(
  users: { profile: { id: string; subscription: { id: string; status: string } | null } }[],
): Promise<Map<string, boolean>> {
  const stripe = getStripe();
  const entries = await Promise.all(
    users
      .filter((user) => user.profile.subscription && PAID_STATUSES.includes(user.profile.subscription.status))
      .map(async (user) => {
        const subscriptionId = user.profile.subscription!.id;
        try {
          const stripeSubscription = await stripe.subscriptions.retrieve(subscriptionId, {
            expand: ["discounts"],
          });
          return [user.profile.id, isCompSubscription(stripeSubscription)] as const;
        } catch (err) {
          console.error(
            `[admin/users] failed to check comp status for subscription ${subscriptionId}`,
            err,
          );
          return [user.profile.id, false] as const;
        }
      }),
  );
  return new Map(entries);
}
