import type Stripe from "stripe";
import { Prisma, prisma } from "@repo/db";
import { getStripe } from "./stripe";
import { CREDIT_SUBUNITS } from "./plans";
import { ensureBillingAccountFromCheckoutSession, resolveCheckoutProfileId, type CheckoutReturnPath } from "./sync";

/**
 * Additive, one-off credit grants — the structural counterpart to
 * `sync.ts`'s subscription grants. Every existing grant path
 * (`applyGrantForState`) is a *set*, keyed by `(tier, period)` markers on
 * `Subscription`, safe to replay any number of times. A top-up purchase or
 * an admin manual grant is inherently *additive* instead — replaying it must
 * not double-credit, and there is no `(tier, period)` to key idempotency off.
 *
 * Two callers, two different idempotency shapes, sharing one locked/ledgered
 * balance-write primitive (`addMilliCreditsLocked`):
 *
 * - `grantCreditPackPurchase` (a completed Stripe Checkout Session) can be
 *   called twice for the *same* session — once from the webhook, once from
 *   the `/checkout/return` recovery page, racing freely — so it's guarded by
 *   a unique constraint on `CreditPackPurchase.stripeCheckoutSessionId`: the
 *   claim insert runs first, inside the same transaction as the balance
 *   write, and the race loser's unique-violation is caught and treated as
 *   "already granted" rather than an error.
 * - `grantAdminAdjustment` is a single authorized admin request with nothing
 *   to race against, so it needs no claim table — just the locked/ledgered
 *   write.
 */

/**
 * `BillingAccount.topupMilliBalance += milliCredits` (floored at zero for a
 * negative amount), plus one `CreditTransaction` row, both inside the
 * caller's transaction. Same `SELECT ... FOR UPDATE` + before/after-snapshot
 * raw-SQL shape as `applyGrantForState` (`sync.ts`) and `debitCredits`
 * (`entitlements.ts`) — additive instead of a set or a subtract.
 *
 * Always writes `topupMilliBalance`, never `subscriptionMilliBalance` — both
 * callers (a purchased credit pack, an admin manual grant/adjustment) are
 * meant to persist across the next subscription renewal rather than being
 * reset by it, which is exactly what the two-bucket split
 * (`BillingAccount`'s schema doc comment) exists to guarantee.
 * `subscriptionMilliBalance` is read (for the ledger's combined-total
 * snapshot) but never written here.
 *
 * Carries no idempotency of its own — it's a floor, not a gate. Both callers
 * below layer their own dedup on top, because they need different shapes of
 * it (see the module doc comment).
 */
async function addMilliCreditsLocked(
  tx: Prisma.TransactionClient,
  profileId: string,
  milliCredits: number,
  type: "topup" | "adjustment",
  note: string | null,
): Promise<{ milliBalanceAfter: number }> {
  const [row] = await tx.$queryRaw<{ balanceAfter: number }[]>`
    WITH before AS (
      SELECT "subscriptionMilliBalance" AS "subBalance", "topupMilliBalance" AS "topupBefore"
      FROM "billing_account"
      WHERE "profileId" = ${profileId}
      FOR UPDATE
    )
    UPDATE "billing_account" AS b
    SET "topupMilliBalance" = GREATEST(before."topupBefore" + ${milliCredits}, 0)
    FROM before
    WHERE b."profileId" = ${profileId}
    RETURNING (before."subBalance" + b."topupMilliBalance") AS "balanceAfter"
  `;
  if (!row) {
    // No BillingAccount for this profile at all — shouldn't happen (every
    // enrolled profile gets one at free-tier signup), so surface it loudly
    // rather than silently dropping the grant.
    throw new Error(`addMilliCreditsLocked: no BillingAccount for profile ${profileId}`);
  }

  await tx.creditTransaction.create({
    data: { profileId, type, milliAmount: milliCredits, milliBalanceAfter: row.balanceAfter, note },
  });

  return { milliBalanceAfter: row.balanceAfter };
}

// ---------------------------------------------------------------------------
// Purchase path — dedupes on the Checkout Session id
// ---------------------------------------------------------------------------

export type GrantPurchaseParams = {
  profileId: string;
  stripeCheckoutSessionId: string;
  /** `CreditPack.id`, denormalized (not an FK) — see `CreditPackPurchase`'s
   * schema doc comment. */
  creditPackId: string | null;
  milliCredits: number;
  amountCents: number;
  currency: string;
};

export type GrantPurchaseOutcome = "granted" | "already_granted";

/**
 * Grant a completed credit-pack Checkout Session's credits exactly once,
 * however many times — or from however many independent code paths — this
 * is called for the same session. `CreditPackPurchase
 * .stripeCheckoutSessionId` (unique) is the claim: it's inserted FIRST
 * inside the transaction, before the balance write, so a losing racer hits
 * the unique violation and rolls back before ever touching the balance.
 */
export async function grantCreditPackPurchase(params: GrantPurchaseParams): Promise<GrantPurchaseOutcome> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.creditPackPurchase.create({
        data: {
          profileId: params.profileId,
          stripeCheckoutSessionId: params.stripeCheckoutSessionId,
          creditPackId: params.creditPackId,
          milliCredits: params.milliCredits,
          amountCents: params.amountCents,
          currency: params.currency,
        },
      });
      await addMilliCreditsLocked(
        tx,
        params.profileId,
        params.milliCredits,
        "topup",
        `stripe:${params.stripeCheckoutSessionId}`,
      );
    });
    return "granted";
  } catch (err) {
    if (typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002") {
      // Lost the race — another caller (the webhook, or this same function
      // called again from the return-page recovery path) already committed
      // this session's grant. Not an error: the user got their credits.
      return "already_granted";
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Admin manual grant — no Stripe session, just an authorized request
// ---------------------------------------------------------------------------

export type AdminGrantParams = {
  profileId: string;
  /** Signed — negative corrects an over-grant. */
  milliCredits: number;
  note: string;
};

/**
 * Admin manual credit grant/adjustment. No purchase-claim row and no dedup
 * beyond normal request semantics — an admin action is authorized per
 * request (`requireAdmin()`), not a Stripe event that can be redelivered or
 * raced by two independent recovery paths. Reuses the same locked/ledgered
 * additive floor as the purchase path (`type: "adjustment"`, the
 * `CreditTransaction.type` reserved for exactly this since the credits
 * migration).
 */
export async function grantAdminAdjustment(params: AdminGrantParams): Promise<{ milliBalanceAfter: number }> {
  return prisma.$transaction((tx) =>
    addMilliCreditsLocked(tx, params.profileId, params.milliCredits, "adjustment", params.note),
  );
}

// ---------------------------------------------------------------------------
// Checkout Session -> grant, for both the webhook and the return-page path
// ---------------------------------------------------------------------------

/** `/checkout/return`'s fallback when nothing else resolves a destination —
 * the real route (`/account/billing`), unlike `sync.ts`'s equivalent
 * constant which predates that route's rename (see the comment there). */
const DEFAULT_TOPUP_RETURN_PATH: CheckoutReturnPath = "/account/billing";

/** Read `profileId`/`creditPackId`/`credits` off a top-up Checkout Session's
 * own metadata (stamped by `createTopUpCheckoutSession` at creation time) —
 * no `line_items` fetch and no `CreditPack` lookup needed on the grant path,
 * since our own backend already knows exactly what it sold. */
function resolveTopUpGrant(
  session: Stripe.Checkout.Session,
): { profileId: string; creditPackId: string; milliCredits: number } | null {
  const { profileId } = resolveCheckoutProfileId(session);
  const creditPackId = session.metadata?.creditPackId;
  const creditsRaw = session.metadata?.credits;
  const credits = creditsRaw ? Number(creditsRaw) : NaN;
  if (!profileId || !creditPackId || !Number.isInteger(credits) || credits <= 0) {
    return null;
  }
  return { profileId, creditPackId, milliCredits: credits * CREDIT_SUBUNITS };
}

/**
 * Does this profile have a `BillingAccount` row for `addMilliCreditsLocked`
 * to write into at all?
 *
 * Checked explicitly rather than discovered as a raw-SQL throw three frames
 * down, because both grant paths reached it that way and neither surfaced
 * anything useful. The row is only ever created by free-tier signup
 * enrollment (`free-tier.ts`, which never throws and quietly gives up if the
 * $0 `PriceTier` is missing or Stripe is unreachable) or by
 * `ensureBillingAccountFromCheckoutSession` (which needs a Stripe customer
 * id — see `createTopUpCheckoutSession`'s `customer_creation` note for how a
 * payment-mode session used to arrive without one). A profile that slipped
 * through both could pay for a pack and get nothing: the webhook 500'd into
 * Stripe's retry queue and `/checkout/return` swallowed the throw and
 * redirected to an unchanged balance, with no error anywhere the buyer could
 * see.
 *
 * `BillingAccount.stripeCustomerId` is non-nullable, so this can't be
 * repaired by creating a placeholder row here — the fix is upstream (always
 * create a Stripe Customer for the session); this just makes the remaining
 * failure legible and terminal instead of opaque.
 */
async function hasBillingAccount(profileId: string): Promise<boolean> {
  const account = await prisma.billingAccount.findUnique({
    where: { profileId },
    select: { profileId: true },
  });
  return account !== null;
}

/**
 * `checkout.session.completed` for `session.mode === "payment"` — the
 * webhook's top-up path, parallel to `handleCheckoutSessionCompleted`
 * (subscription mode) in `sync.ts`.
 */
export async function handleTopUpCheckoutSessionCompleted(
  session: Stripe.Checkout.Session,
): Promise<GrantPurchaseOutcome | "unattributable" | "not_ready" | "no_billing_account"> {
  await ensureBillingAccountFromCheckoutSession(session);

  if (session.payment_status !== "paid") {
    console.warn(`[stripe] top-up session ${session.id} completed but not yet paid (${session.payment_status})`);
    return "not_ready";
  }

  const grant = resolveTopUpGrant(session);
  if (!grant) {
    console.error(
      `[stripe] top-up session ${session.id} has no resolvable profileId/creditPackId/credits metadata`,
    );
    return "unattributable";
  }

  if (!(await hasBillingAccount(grant.profileId))) {
    console.error(
      `[stripe] top-up session ${session.id} is paid but profile ${grant.profileId} has no BillingAccount ` +
        `(session customer=${typeof session.customer === "string" ? session.customer : (session.customer?.id ?? "null")}) ` +
        `— credits NOT granted, refund or grant manually`,
    );
    return "no_billing_account";
  }

  return grantCreditPackPurchase({
    profileId: grant.profileId,
    stripeCheckoutSessionId: session.id,
    creditPackId: grant.creditPackId,
    milliCredits: grant.milliCredits,
    amountCents: session.amount_total ?? 0,
    currency: session.currency ?? "usd",
  });
}

export type ReconcileTopUpResult = {
  outcome: GrantPurchaseOutcome | "not_ready" | "mismatch" | "unattributable" | "no_billing_account";
  returnPath: CheckoutReturnPath;
};

/**
 * Sync + grant from a completed payment-mode Checkout Session — the recovery
 * path `/checkout/return` uses when `kind=topup` (see the webhook-independent
 * `reconcileCheckoutSession` this mirrors, for subscriptions). Nothing
 * subscription-shaped to sync here: the whole job is "credit this session's
 * pack exactly once," which `grantCreditPackPurchase` already makes safe to
 * call alongside the webhook handling the same session independently.
 *
 * `expectedProfileId` must come from the caller's own session, never the
 * query string — same reasoning as `reconcileCheckoutSession`.
 */
export async function reconcileTopUpCheckoutSession(
  checkoutSessionId: string,
  expectedProfileId: string,
): Promise<ReconcileTopUpResult> {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId);
  // `resolveCheckoutProfileId`'s `returnPath` decodes `client_reference_id`,
  // which `createTopUpCheckoutSession` never sets (only `metadata` — see its
  // doc comment) — so that field is always just `sync.ts`'s stale
  // subscription-era fallback for a top-up session, never a real one. Use
  // `profileId` from it (real, metadata-backed attribution) but not
  // `returnPath`; the caller (`/checkout/return`) always has an explicit
  // `?returnPath=` query param anyway, and `DEFAULT_TOPUP_RETURN_PATH` is
  // this module's own correct fallback for the rare case it doesn't.
  const { profileId } = resolveCheckoutProfileId(session);

  if (profileId && profileId !== expectedProfileId) {
    return { outcome: "mismatch", returnPath: DEFAULT_TOPUP_RETURN_PATH };
  }
  if (session.mode !== "payment" || session.status !== "complete" || session.payment_status !== "paid") {
    return { outcome: "not_ready", returnPath: DEFAULT_TOPUP_RETURN_PATH };
  }

  await ensureBillingAccountFromCheckoutSession(session);

  const grant = resolveTopUpGrant(session);
  if (!grant) {
    console.error(`[stripe] top-up session ${session.id} has no resolvable grant metadata (return-page path)`);
    return { outcome: "unattributable", returnPath: DEFAULT_TOPUP_RETURN_PATH };
  }

  if (!(await hasBillingAccount(grant.profileId))) {
    console.error(
      `[stripe] top-up session ${session.id} is paid but profile ${grant.profileId} has no BillingAccount ` +
        `(return-page path) — credits NOT granted, refund or grant manually`,
    );
    return { outcome: "no_billing_account", returnPath: DEFAULT_TOPUP_RETURN_PATH };
  }

  const outcome = await grantCreditPackPurchase({
    profileId: grant.profileId,
    stripeCheckoutSessionId: session.id,
    creditPackId: grant.creditPackId,
    milliCredits: grant.milliCredits,
    amountCents: session.amount_total ?? 0,
    currency: session.currency ?? "usd",
  });

  return { outcome, returnPath: DEFAULT_TOPUP_RETURN_PATH };
}
