import { prisma } from "@repo/db";
import { seedProfileDefaults } from "@repo/db/queries";
import { getStripe } from "./stripe";
import { syncNewSubscriptionWithInitialGrant } from "./sync";

/**
 * Auto-enrollment into the $0/mo free tier for every new Profile (called
 * from `apps/web/lib/auth.ts`'s `user.create.before` hook). Not part of
 * docs/plans/credits-billing-migration.md; agreed separately as a net-new
 * feature on top of it.
 *
 * The free tier is not a distinct concept in the data model — it's just
 * whichever active `PriceTier` has `unitAmountCents === 0`, flowing through
 * the exact same `Subscription`/`BillingAccount`/`CreditTransaction`
 * machinery as every paid tier (same "no special-casing" philosophy as
 * `comp.ts`'s admin comp grants, which are a real Stripe subscription against
 * a 100%-off coupon rather than a synthetic local entitlement). A $0 Price
 * doesn't require a payment method, so `stripe.subscriptions.create` here
 * succeeds with no card on file.
 */

/** Find the active $0 `PriceTier` to enroll new profiles into. There should
 * be exactly one at a time; if none is found (e.g. the catalog hasn't been
 * bootstrapped yet), this is a "log and leave alone" situation like the rest
 * of this package — not an error, since a profile with no `Subscription` yet
 * is already handled correctly everywhere else as "unpaid". */
async function findActiveFreeTier() {
  return prisma.priceTier.findFirst({
    where: { active: true, unitAmountCents: 0 },
  });
}

/**
 * Enroll `profileId` in the free tier: create a Stripe Customer + a $0
 * subscription against the free `PriceTier`, then sync it locally and grant
 * its initial credits via `syncNewSubscriptionWithInitialGrant` — the same
 * idempotent "create subscription + grant initial credits" logic every other
 * subscription-creation path (checkout, admin comp) shares.
 *
 * Idempotent by construction: a profile that already has a `BillingAccount`
 * or `Subscription` returns immediately without calling Stripe again, so
 * calling this more than once for the same profile (e.g. a retried signup)
 * never creates a duplicate Stripe Customer/Subscription.
 *
 * Never throws — every Stripe call is wrapped in try/catch. This runs from
 * `after()` in the auth hook, post-response, but a signup path is still the
 * last place we want an unhandled billing failure to matter: a profile that
 * fails enrollment just has no `Subscription`/`BillingAccount` yet, which
 * every existing code path (getEntitlements, paidProfileWhere) already
 * treats correctly as "unpaid".
 */
export async function enrollFreeTier(profileId: string, email: string | null): Promise<void> {
  try {
    const [existingBillingAccount, existingSubscription] = await Promise.all([
      prisma.billingAccount.findUnique({ where: { profileId } }),
      prisma.subscription.findUnique({ where: { profileId } }),
    ]);
    if (existingBillingAccount || existingSubscription) return;

    const tier = await findActiveFreeTier();
    if (!tier) {
      console.warn(
        `[billing] enrollFreeTier: no active $0 PriceTier found — skipping free-tier enrollment for profile ${profileId}. Has the free-tier Price been created and bootstrapped yet?`,
      );
      return;
    }

    const stripe = getStripe();
    const customer = await stripe.customers.create({
      ...(email ? { email } : {}),
      metadata: { profileId },
    });

    await prisma.billingAccount.upsert({
      where: { profileId },
      create: { profileId, stripeCustomerId: customer.id },
      update: { stripeCustomerId: customer.id },
    });

    const subscription = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: tier.stripePriceId }],
      metadata: { profileId },
    });

    const outcome = await syncNewSubscriptionWithInitialGrant(
      subscription,
      `free-tier-enrollment:${profileId}`,
    );
    if (outcome !== "synced") {
      console.error(
        `[billing] enrollFreeTier: subscription ${subscription.id} for profile ${profileId} did not sync (outcome=${outcome})`,
      );
    }
  } catch (err) {
    console.error(`[billing] enrollFreeTier failed for profile ${profileId}`, err);
  }
}

/**
 * The one "let this profile actually use the product" chokepoint — enrolls
 * the free tier and seeds notification-preference defaults. Called both at
 * signup for a profile with a valid invite (`apps/web/lib/auth.ts`'s
 * `user.create.before` hook), and lazily by `apps/web/lib/require-app-access.ts`
 * the first time it observes that a previously-blocked profile (created with
 * no invite) has since gained access — e.g. an admin invited that email
 * after the account already existed. Safe to call more than once for the
 * same profile: `enrollFreeTier` no-ops once a `BillingAccount`/`Subscription`
 * exists, and `seedProfileDefaults` upserts with `update: {}`.
 */
export async function activateProfileAccess(
  profileId: string,
  email: string | null,
): Promise<void> {
  await enrollFreeTier(profileId, email);
  try {
    await seedProfileDefaults(profileId);
  } catch (err) {
    console.error(`[billing] activateProfileAccess: failed to seed profile defaults`, err);
  }
}
