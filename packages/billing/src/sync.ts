import type Stripe from "stripe";
import { Prisma, prisma } from "@repo/db";
import { getStripe } from "./stripe";
import { CREDIT_SUBUNITS } from "./plans";

/**
 * Pulling Stripe subscription state into our local mirror, and the credits
 * ledger that rides along with it.
 *
 * This is the one place that writes the `Subscription` and `CreditTransaction`
 * tables. Multiple callers need the subscription-only half — the webhook (the
 * normal path) and the post-checkout return page (a webhook-independent
 * recovery path) — and they must agree exactly, or the recovery path becomes
 * its own source of drift. Credits are only ever granted from the webhook
 * (see `handleCheckoutSessionCompleted` / `handleSubscriptionUpdated`) — see
 * docs/plans/credits-billing-migration.md, "Webhook handler design".
 */

export type SyncOutcome =
  | "synced"
  | "unattributable" // no profile owns this subscription
  | "superseded"; // event concerns a subscription this profile has replaced

/** `CreditTransaction.type` values this module writes. `"debit"` and
 * `"adjustment"` are written elsewhere (usage debits, admin actions). */
type GrantTransactionType = "grant" | "upgrade_grant" | "renewal_topup";

/**
 * Any in-app path a checkout is allowed to return to — wherever the
 * `UpgradeButton` that started it was rendered. `parseClientReferenceId`
 * falls back to `DEFAULT_RETURN_PATH` for anything that doesn't decode to a
 * same-app path, so a malformed/tampered `client_reference_id` can only ever
 * redirect the browser somewhere already inside the app, never off-site.
 */
export type CheckoutReturnPath = string;
const DEFAULT_RETURN_PATH: CheckoutReturnPath = "/profile/billing";

/**
 * Packs the profile id and the page the checkout was started from into the
 * one opaque string Stripe's Payment Link carries through as
 * `client_reference_id` (see `apps/web/lib/checkout-url.ts`) — a Payment Link
 * has no per-checkout custom fields, so this is the only channel back.
 *
 * DEPRECATED (docs/plans/credits-billing-migration.md, "Backend endpoints" #1):
 * the new backend-created Checkout Session stamps `metadata.profileId`
 * directly, which `resolveCheckoutProfileId` below now checks first — this
 * whole base64url `client_reference_id` scheme only existed to work around a
 * Payment Link having no server-side session-creation call to stamp anything
 * onto. Kept as a fallback (not removed) because `apps/web/app/checkout/return`
 * still decodes a `returnPath` out of it; that route is Phase 6
 * ("upgrade entry points + return-to-origin flow") work, out of scope here.
 *
 * Stripe only allows alphanumeric characters, dashes, and underscores in the
 * `client_reference_id` URL parameter on a Payment Link — anything else
 * (e.g. a `::` delimiter or a `/`-containing path) is silently dropped, and
 * the session comes back with `client_reference_id: null`. Base64url's
 * alphabet (`A-Z a-z 0-9 - _`) is exactly that allowed set, so the return
 * path — which can be any in-app path, including dynamic routes like
 * `/sessions/{slug}` — is base64url-encoded before joining, with `__`
 * (profile ids are cuids and don't contain a double underscore, so splitting
 * on the last `__` reliably separates the two even if a single `_` shows up
 * in an id).
 */
const DELIMITER = "__";

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function base64UrlDecode(value: string): string | null {
  try {
    return Buffer.from(value, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

/** Only a same-app relative path is a valid return target — never an
 * absolute URL or a protocol-relative one (`//evil.com`), which a browser
 * redirect would otherwise follow off-site. */
function isSafeReturnPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("://");
}

export function encodeClientReferenceId(profileId: string, returnPath: CheckoutReturnPath): string {
  return `${profileId}${DELIMITER}${base64UrlEncode(returnPath)}`;
}

function parseClientReferenceId(raw: string | null | undefined): {
  profileId: string | null;
  returnPath: CheckoutReturnPath;
} {
  if (!raw) return { profileId: null, returnPath: DEFAULT_RETURN_PATH };
  const separatorIndex = raw.lastIndexOf(DELIMITER);
  if (separatorIndex === -1) return { profileId: raw || null, returnPath: DEFAULT_RETURN_PATH };
  const profileId = raw.slice(0, separatorIndex);
  const decoded = base64UrlDecode(raw.slice(separatorIndex + DELIMITER.length));
  const returnPath = decoded && isSafeReturnPath(decoded) ? decoded : DEFAULT_RETURN_PATH;
  return { profileId: profileId || null, returnPath };
}

/** `metadata.profileId` (the real, backend-stamped attribution) wins over the
 * legacy base64url `client_reference_id` scheme — see the deprecation note
 * above `DELIMITER`. */
function resolveCheckoutProfileId(session: Stripe.Checkout.Session): {
  profileId: string | null;
  returnPath: CheckoutReturnPath;
} {
  const metadataProfileId = session.metadata?.profileId;
  if (metadataProfileId) {
    const { returnPath } = parseClientReferenceId(session.client_reference_id);
    return { profileId: metadataProfileId, returnPath };
  }
  return parseClientReferenceId(session.client_reference_id);
}

/** The subscription's plan item — carries the price + billing period. Only
 * ever one item (a tier is a single flat price, no metered add-on), but
 * takes the first defensively rather than assuming length 1. */
function pickBaseItem(subscription: Stripe.Subscription): Stripe.SubscriptionItem {
  return subscription.items.data[0]!;
}

/**
 * Ensure a `BillingAccount` row exists for the profile that completed a
 * checkout, keyed off `metadata.profileId` (primary) or the legacy
 * `client_reference_id` (fallback — see the deprecation note above).
 *
 * For a brand-new subscriber this is the backend's first contact with this
 * Stripe customer — there's no earlier step that would have created this row.
 * A session with no resolvable profile id is logged and left alone —
 * `resolveProfileId`'s customer-id fallback then has nothing to find, and the
 * subscription sync reports "unattributable".
 */
export async function ensureBillingAccountFromCheckoutSession(
  session: Stripe.Checkout.Session,
): Promise<void> {
  const { profileId } = resolveCheckoutProfileId(session);
  const customerId =
    typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null);
  console.log(
    `[stripe] session ${session.id}: resolved profileId=${profileId}, customer=${customerId}`,
  );
  if (!profileId || !customerId) {
    console.error(
      `[stripe] checkout.session.completed with no resolvable profileId/customer (session ${session.id})`,
    );
    return;
  }

  try {
    await prisma.billingAccount.upsert({
      where: { profileId },
      create: { profileId, stripeCustomerId: customerId },
      update: { stripeCustomerId: customerId },
    });
  } catch (err) {
    // Lost a race with a concurrent webhook delivery for the same session —
    // the other request already wrote the row, so there's nothing left to do.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) {
      throw err;
    }
  }
}

async function resolveProfileId(subscription: Stripe.Subscription): Promise<string | null> {
  // Real attribution: `subscription_data.metadata.profileId`, stamped by the
  // backend-created Checkout Session (see docs/plans/credits-billing-migration.md,
  // "Backend endpoints" #1) — the primary path for every subscription created
  // going forward.
  const metadataProfileId = subscription.metadata.profileId;
  if (metadataProfileId) return metadataProfileId;

  // Fallback: look up by the Stripe customer, which
  // `ensureBillingAccountFromCheckoutSession` has already attached to a
  // `BillingAccount` by the time this runs. This is the only path for
  // subscriptions created before the migration (Payment Link checkouts,
  // which had no server-side session-creation call to stamp metadata onto).
  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const billingAccount = await prisma.billingAccount.findUnique({
    where: { stripeCustomerId: customerId },
  });
  return billingAccount?.profileId ?? null;
}

type PriceTierRow = Awaited<ReturnType<typeof prisma.priceTier.findUnique>>;

type CoreSyncResult =
  | { outcome: "unattributable" | "superseded" }
  | {
      outcome: "synced";
      profileId: string;
      tier: NonNullable<PriceTierRow>;
      currentPeriodStart: Date;
      /** The subscription row as it stood *before* this write — same
       * subscription id only. `null` when there was nothing on file yet, or
       * when the row on file was for a *different* subscription (a
       * resubscribe after cancellation) — in both cases there's no prior
       * state on this subject to diff against. */
      previous: { tierId: string; currentPeriodStart: Date } | null;
    };

/**
 * Resolve the profile, apply the stale-subject guard, resolve the tier, and
 * upsert the `Subscription` row. Shared by every subscription-sync entry
 * point below so the guard/upsert logic lives in exactly one place.
 *
 * Takes an already-fetched subscription so the caller controls the read (the
 * webhook re-fetches by id; the checkout return page expands it off the
 * session).
 */
async function resolveAndUpsertSubscription(
  subscription: Stripe.Subscription,
): Promise<CoreSyncResult> {
  const profileId = await resolveProfileId(subscription);
  if (!profileId) return { outcome: "unattributable" };

  // Guard against a *stale subject*. Re-fetching from the API protects
  // against stale payloads, but not against a late or redelivered event about
  // a subscription that has since been replaced. One row per profile means a
  // delayed event for a cancelled `sub_A` would otherwise overwrite the
  // active `sub_B` the customer resubscribed with, silently revoking access
  // they are paying for.
  const existing = await prisma.subscription.findUnique({ where: { profileId } });
  const incomingCreatedAt = new Date(subscription.created * 1000);
  if (
    existing &&
    existing.id !== subscription.id &&
    existing.stripeCreatedAt &&
    incomingCreatedAt <= existing.stripeCreatedAt
  ) {
    return { outcome: "superseded" };
  }

  const baseItem = pickBaseItem(subscription);
  const tier = await prisma.priceTier.findUnique({ where: { stripePriceId: baseItem.price.id } });
  if (!tier) {
    // Not a normal "log and leave alone" case: `tierId` is a required FK, so
    // there is nothing safe to upsert. Most likely the catalog sync for this
    // price hasn't landed yet — throw so the webhook returns 5xx and Stripe
    // redelivers, rather than silently dropping the subscription.
    throw new Error(
      `No PriceTier found for Stripe price ${baseItem.price.id} (subscription ${subscription.id}) — has the price.* catalog sync run for it yet?`,
    );
  }

  const currentPeriodStart = new Date(baseItem.current_period_start * 1000);
  const fields = {
    id: subscription.id,
    status: subscription.status,
    tierId: tier.id,
    currentPeriodStart,
    currentPeriodEnd: new Date(baseItem.current_period_end * 1000),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    stripeCreatedAt: incomingCreatedAt,
  };

  await prisma.subscription.upsert({
    where: { profileId },
    create: { profileId, ...fields },
    update: fields,
  });

  const previous =
    existing && existing.id === subscription.id
      ? { tierId: existing.tierId, currentPeriodStart: existing.currentPeriodStart }
      : null;

  return { outcome: "synced", profileId, tier, currentPeriodStart, previous };
}

/**
 * Set `BillingAccount.creditMilliBalance` to exactly `tierCredits` (whole
 * credits, as read off the tier catalog) and log the `CreditTransaction` —
 * always a *set*, never additive (see "Monthly renewal semantics" in the
 * plan: renewal is a top-up, not a rollover, and clobbers any mid-cycle
 * admin/goodwill adjustment on purpose).
 *
 * `tierCredits` is multiplied by `CREDIT_SUBUNITS` here, at the one place a
 * whole-credit tier grant becomes a millicredit balance write — every other
 * write to `creditMilliBalance` (`debitCredits`, `reserveCredits`,
 * `settleHold`, `releaseHold`) already deals exclusively in millicredits, so
 * a grant that skipped this conversion would leave the balance 1000x short
 * of what the tier promises.
 *
 * `milliAmount` on the transaction is the actual signed delta (target minus
 * whatever was on the books before), not the target itself — a downgrade
 * activating at renewal can *reduce* the balance, and the transaction log
 * should reflect that rather than always reading as a credit.
 *
 * Runs in a transaction so `milliBalanceAfter` is always an accurate
 * snapshot even under concurrent writes (e.g. a redelivery racing the
 * original delivery).
 */
async function setCreditsBalance(
  profileId: string,
  tierCredits: number,
  type: GrantTransactionType,
  note: string,
): Promise<void> {
  const targetMilliBalance = tierCredits * CREDIT_SUBUNITS;
  await prisma.$transaction(async (tx) => {
    const before = await tx.billingAccount.findUniqueOrThrow({ where: { profileId } });
    const updated = await tx.billingAccount.update({
      where: { profileId },
      data: { creditMilliBalance: targetMilliBalance },
    });
    await tx.creditTransaction.create({
      data: {
        profileId,
        type,
        milliAmount: targetMilliBalance - before.creditMilliBalance,
        milliBalanceAfter: updated.creditMilliBalance,
        note,
      },
    });
  });
}

/**
 * Write a Stripe subscription into the local mirror, with no credits side
 * effect. Used for event types that only ever move `status`/period fields
 * without a credits-relevant transition of their own — `customer.subscription.
 * {created,paused,resumed,trial_will_end}`, `invoice.*`, and
 * `customer.subscription.deleted` (see "Webhook handler design": cancellation
 * leaves `creditMilliBalance` untouched on purpose) — plus the post-checkout
 * return page's recovery sync.
 *
 * Throws only on failures worth retrying — an unattributable or superseded
 * subscription is a normal, terminal outcome, not an error.
 */
export async function syncSubscriptionRecord(
  subscription: Stripe.Subscription,
): Promise<SyncOutcome> {
  const result = await resolveAndUpsertSubscription(subscription);
  return result.outcome;
}

/** Fetch a subscription by id and sync it (no credits side effect — see
 * `syncSubscriptionRecord`). The webhook's path for every subscription event
 * except `checkout.session.completed` and `customer.subscription.updated`,
 * which have their own credits-aware handlers below. */
export async function syncSubscriptionById(subscriptionId: string): Promise<SyncOutcome> {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  return syncSubscriptionRecord(subscription);
}

/**
 * `checkout.session.completed` — signup. Re-fetches the subscription,
 * resolves its tier, upserts `Subscription`, and grants the tier's initial
 * credits unconditionally (`CreditTransaction.type: "grant"`).
 *
 * Idempotent redelivery is handled one layer up: the webhook route's
 * `StripeWebhookEvent` claim/complete ledger dedupes on the Stripe event id
 * before this ever runs a second time for the same event.
 */
export async function handleCheckoutSessionCompleted(
  session: Stripe.Checkout.Session,
): Promise<SyncOutcome> {
  await ensureBillingAccountFromCheckoutSession(session);

  const subscriptionId =
    typeof session.subscription === "string" ? session.subscription : (session.subscription?.id ?? null);
  if (!subscriptionId) {
    console.error(`[stripe] checkout.session.completed with no subscription (session ${session.id})`);
    return "unattributable";
  }

  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  return syncNewSubscriptionWithInitialGrant(subscription, `stripe:${session.id}`);
}

/**
 * Shared by `handleCheckoutSessionCompleted` (webhook path) and
 * `reconcileCheckoutSession` (post-checkout-return recovery path) — both
 * need to upsert the `Subscription` row for a just-created subscription *and*
 * grant that tier's initial credits exactly once, whichever of the two runs
 * first. Also used directly by any caller that creates a Stripe subscription
 * outside of Checkout (e.g. `free-tier.ts`'s backend-only free-tier
 * enrollment) — the name is subject-neutral (not "checkout") for that reason.
 *
 * Idempotency: the initial grant only ever fires the first time a
 * `Subscription` row is created for this subscription id — `previous` from
 * `resolveAndUpsertSubscription` is non-null only when a row for this exact
 * subscription id already existed before this call, meaning some earlier
 * call already wrote it and, if it was the one that created the row, already
 * granted credits then. A second call for the same subscription (redelivery,
 * or recovery running after the webhook already landed) sees `previous !==
 * null` and skips the grant — it does not matter which caller got there
 * first, or how many times it's called.
 */
export async function syncNewSubscriptionWithInitialGrant(
  subscription: Stripe.Subscription,
  note: string,
): Promise<SyncOutcome> {
  const result = await resolveAndUpsertSubscription(subscription);
  if (result.outcome !== "synced") return result.outcome;

  if (result.previous === null) {
    await setCreditsBalance(result.profileId, result.tier.credits, "grant", note);
  }

  return "synced";
}

/** Fetch a subscription by id and sync it with the same initial-grant
 * semantics as `syncNewSubscriptionWithInitialGrant` (grants once, on first
 * sight of this subscription id; a no-op on any later replay).
 *
 * The webhook's path for `customer.subscription.created` specifically —
 * unlike every other event in `SUBSCRIPTION_SYNC_EVENTS`, this one needs
 * grant awareness: it's the defensive reconciliation path for
 * `free-tier.ts`'s synchronous signup-time enrollment (and, incidentally,
 * for a backend-created subscription created outside Checkout generally). If
 * the signup process crashes after `stripe.subscriptions.create()` succeeds
 * but before the synchronous `syncNewSubscriptionWithInitialGrant` call
 * lands, the profile is left with a `BillingAccount` but no `Subscription`
 * row and a zero `creditMilliBalance` — this redelivery-driven retry is the only
 * thing that ever fixes that. Safe to also fire for ordinary
 * Payment-Link-driven paid subscriptions (Stripe always emits
 * `customer.subscription.created` alongside `checkout.session.completed`,
 * in either order): `resolveAndUpsertSubscription`'s `previous` check makes
 * the grant idempotent regardless of which of the two events lands first. */
export async function syncNewSubscriptionByIdWithInitialGrant(
  subscriptionId: string,
  note: string,
): Promise<SyncOutcome> {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  return syncNewSubscriptionWithInitialGrant(subscription, note);
}

/**
 * `customer.subscription.updated` — the workhorse. Fires on tier switches,
 * period rollover, reactivation, and status transitions alike; diffs against
 * what's on file *before* overwriting to derive what happened.
 *
 * Unified credits rule (see "Webhook handler design" in the plan): if
 * *either* the tier changed *or* the period rolled over, set
 * `creditMilliBalance` to the new active tier's credits — always a set, never
 * additive. `"renewal_topup"` wins the label whenever the period rolled
 * (regardless of whether the tier also changed); `"upgrade_grant"` is only
 * for a tier change with no period roll. Neither changing → no credit write.
 * Because it's a set keyed off the diff against what's already on file, this
 * is naturally idempotent: replaying the same subscription snapshot a second
 * time finds nothing changed and writes nothing.
 */
export async function handleSubscriptionUpdated(subscriptionId: string): Promise<SyncOutcome> {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  const result = await resolveAndUpsertSubscription(subscription);
  if (result.outcome !== "synced") return result.outcome;

  const { profileId, tier, currentPeriodStart, previous } = result;
  const tierChanged = !previous || previous.tierId !== tier.id;
  const periodRolled = !previous || previous.currentPeriodStart.getTime() !== currentPeriodStart.getTime();

  if (!tierChanged && !periodRolled) {
    return "synced";
  }

  const type: GrantTransactionType = periodRolled ? "renewal_topup" : "upgrade_grant";
  await setCreditsBalance(profileId, tier.credits, type, `stripe:${subscription.id}`);

  return "synced";
}

export type ReconcileResult = {
  outcome: SyncOutcome | "not_ready" | "mismatch";
  /** Where the checkout was started from — `/checkout/return` (the fixed
   * redirect target) sends the browser on here. Always a validated in-app
   * path, regardless of outcome. */
  returnPath: CheckoutReturnPath;
};

/**
 * Sync from a completed Checkout Session — the recovery path used by
 * `/checkout/return` (and, as a fallback, `/profile/billing?checkout=success`).
 *
 * Stripe's webhook is the primary mechanism and is usually faster than the
 * redirect, so this is normally a no-op that simply confirms what's already
 * there. It matters in the case that has no other recovery: the webhook was
 * dropped or is failing, and without this the customer sits looking at their
 * old plan they've just paid to upgrade from.
 *
 * Shares `syncNewSubscriptionWithInitialGrant` with the webhook's
 * `handleCheckoutSessionCompleted` — whichever of the two runs first grants
 * the tier's initial credits; the other sees `previous !== null` and skips
 * the grant, so a dropped webhook no longer leaves a new subscriber with a
 * correct `Subscription` row but a zero `creditMilliBalance`.
 *
 * `expectedProfileId` must come from the caller's own session, never the
 * query string — a session id in a URL is guessable enough that it should
 * not be able to sync somebody else's subscription.
 */
export async function reconcileCheckoutSession(
  checkoutSessionId: string,
  expectedProfileId: string,
): Promise<ReconcileResult> {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, {
    expand: ["subscription"],
  });
  const { profileId, returnPath } = resolveCheckoutProfileId(session);

  if (profileId && profileId !== expectedProfileId) {
    return { outcome: "mismatch", returnPath: DEFAULT_RETURN_PATH };
  }

  // First contact for a brand-new subscriber landing on the return page
  // ahead of the webhook — ensure the BillingAccount exists before syncing
  // the subscription below.
  await ensureBillingAccountFromCheckoutSession(session);

  const subscription = session.subscription;
  if (!subscription || typeof subscription === "string") return { outcome: "not_ready", returnPath };
  if (session.status !== "complete") return { outcome: "not_ready", returnPath };

  // Note the write itself is still keyed by the subscription's own resolved
  // profile, not by the caller — so even a guessed session id can only cause
  // somebody else's subscription to be synced *correctly*, never redirected
  // onto the caller's profile.
  const outcome = await syncNewSubscriptionWithInitialGrant(
    subscription,
    `stripe:${session.id}`,
  );
  return { outcome, returnPath };
}
