import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { CREDIT_COST_MICRO_USD, CREDIT_SUBUNITS, MIN_CHARGE_MILLICREDITS } from "./plans";
import { UsageLimitError } from "./errors";

/** Subscription statuses that grant access — `past_due` gets a grace period rather than an immediate cutoff. */
export const PAID_STATUSES: readonly string[] = ["active", "trialing", "past_due"];

/**
 * Prisma `Profile` where-clause matching anyone with a real Subscription
 * row. Shared so every batch job (the report/reminder/prompt/usage-alert
 * crons) uses the exact same definition as `getEntitlements`, instead of
 * each re-deriving it from `Subscription` alone.
 *
 * There's no free/paid split anymore — every signed-up user has a real
 * Stripe-backed `Subscription` (free-tier signups are enrolled on a $0
 * tier), so this now matches effectively all users. `status`/`periodStart`/
 * `periodEnd` stay informational; the only thing that actually gates an LLM
 * call is `creditsBalance` (see `canUseLlm`/`assertLlmAllowed` below).
 *
 * `FreePaidTier` (the old admin comp mechanism) no longer exists — comps are
 * a real Stripe subscription with a 100%-off coupon, flowing through this
 * same `subscription` branch with no special case (see
 * docs/plans/credits-billing-migration.md).
 */
export function paidProfileWhere(): Prisma.ProfileWhereInput {
  return {
    subscription: { isNot: null },
  };
}

export type Entitlements = {
  status: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  /** Whole credits remaining — the user-facing unit, floored down from
   * `BillingAccount.subscriptionMilliBalance + topupMilliBalance` (Phase 3's
   * internal millicredit precision, see `CREDIT_SUBUNITS`). Floored rather
   * than rounded so this never claims a credit is available that a call
   * can't actually spend (`MIN_CHARGE_MILLICREDITS` is a full credit, so any
   * real charge needs at least one whole credit's worth of millicredits).
   * See `CREDIT_COST_MICRO_USD` for what one credit costs us at provider
   * rates.
   *
   * **Clamped at zero.** `reserveCredits` (see its doc comment) lets the
   * call that empties an account's balance actually run rather than
   * refusing it for want of a few more millicredits, which can leave the
   * raw milli balance negative until the next grant/renewal. That raw
   * number is real and lives on `BillingAccount`/`CreditTransaction` for
   * anyone who needs it (e.g. an admin support view) — every user-facing
   * surface reads it through here instead, and here it never reads below
   * zero. `canUseLlm` below is unaffected: it still gates on the raw
   * (unclamped) millicredit total, so a negative balance still blocks the
   * next call even though this field just shows 0. */
  creditsBalance: number;
  /** `creditsBalance` split by source — this period's subscription grant vs.
   * persistent top-up credits (see `BillingAccount`'s schema doc comment).
   * Always sums to `creditsBalance` (modulo each bucket's own floor). For UI
   * that wants to show the split (e.g. /account/billing); `canUseLlm` and
   * every debit path only ever care about the combined total. Also clamped
   * at zero, same reasoning as `creditsBalance` — `subscriptionMilliBalance`
   * itself can never go negative (`reserveCredits` always caps what it draws
   * from that bucket at what's there), so only `topupCreditsBalance` can
   * actually be pulled up to 0 by the clamp in practice. */
  subscriptionCreditsBalance: number;
  topupCreditsBalance: number;
  canUseLlm: boolean;
  /**
   * Why `canUseLlm` is false. `"no_credits"` when the balance has hit zero;
   * `"none"` whenever usage is still allowed.
   */
  limitReason: "none" | "no_credits";
  isAdmin: boolean;
};

/**
 * Read-only view of a user's billing state. Pure DB reads (User role +
 * Subscription + BillingAccount) — never calls the Stripe API, so this is
 * safe to call on every LLM-gated request.
 *
 * Reads `BillingAccount`'s two balances directly — no `LlmUsage`
 * aggregation on this path. `LlmUsage` rows are still written for
 * cost-tracking/admin visibility (see `getUsageCostSummary`/
 * `getUsageCostByProfile` in `@repo/db`'s `queries/usage.ts`, and
 * `/admin/billing`); they just no longer feed this gate.
 *
 * There's no free/paid feature split: every user can use every feature.
 * `canUseLlm` is the **only** gate left, and it's purely a credits check —
 * see `reserveCredits`/`debitCredits`/`milliCreditsForCostMicroUsd` below for
 * how the balance is spent. `Entitlements.creditsBalance` is whole credits,
 * floored down from the raw millicredit total — see that field's doc
 * comment.
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const profileId = await resolveProfileId(userId);
  const [user, subscription, billingAccount] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.subscription.findUnique({ where: { profileId } }),
    prisma.billingAccount.findUnique({ where: { profileId } }),
  ]);

  // Informational only — does not affect `canUseLlm`. This reads the same
  // `role` field that gates the content-management `/admin` CMS area, kept
  // as a separate predicate on purpose so "can manage content" and "gets AI
  // features for free" can't drift into meaning the same thing by accident.
  const isAdmin = user?.role === "admin";
  const status = subscription?.status ?? null;
  const periodStart = subscription?.currentPeriodStart ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? null;
  const subscriptionMilliBalance = billingAccount?.subscriptionMilliBalance ?? 0;
  const topupMilliBalance = billingAccount?.topupMilliBalance ?? 0;
  // "Available" is always the sum of both buckets — see the doc comment on
  // BillingAccount for the split and why a debit draws subscription first,
  // topup second.
  const creditMilliBalance = subscriptionMilliBalance + topupMilliBalance;
  // Gate on the raw millicredit balance, not the floored/clamped whole-credit
  // display number: `reserveCredits` (see its doc comment) lets the call
  // that empties the balance actually run, which can leave this raw total
  // negative until the next grant/renewal — `canUseLlm` has to see that real
  // negative number to keep blocking further spend, even though the display
  // fields below floor a negative balance to "0 credits" rather than a
  // confusing negative one.
  const canUseLlm = creditMilliBalance > 0;
  // Floored down, then clamped up at zero for display — see `creditsBalance`
  // and `topupCreditsBalance`'s doc comments on `Entitlements` for why a
  // negative raw balance is real (and gates `canUseLlm` above) but never
  // shown as one.
  const creditsBalance = Math.max(0, Math.floor(creditMilliBalance / CREDIT_SUBUNITS));
  const limitReason: Entitlements["limitReason"] = canUseLlm ? "none" : "no_credits";

  return {
    status,
    periodStart,
    periodEnd,
    creditsBalance,
    // Whole-credit split, for surfaces that want to show "X this period + Y
    // top-up" (e.g. /account/billing) rather than just the combined total.
    // `subscriptionMilliBalance` structurally never goes negative (see
    // `reserveCredits`), so its clamp is a no-op in practice; kept for the
    // same "never show the user a negative number" invariant regardless.
    subscriptionCreditsBalance: Math.max(0, Math.floor(subscriptionMilliBalance / CREDIT_SUBUNITS)),
    topupCreditsBalance: Math.max(0, Math.floor(topupMilliBalance / CREDIT_SUBUNITS)),
    canUseLlm,
    limitReason,
    isAdmin,
  };
}

/**
 * Same as `getEntitlements`, but throws `UsageLimitError` when the user is
 * out of credits. Every user can reach this far — access isn't gated, only
 * further LLM spend is.
 */
export async function assertLlmAllowed(userId: string): Promise<Entitlements> {
  const entitlements = await getEntitlements(userId);

  if (!entitlements.canUseLlm) {
    throw new UsageLimitError(undefined, entitlements.periodEnd);
  }

  return entitlements;
}

/**
 * Convert a provider-cost figure (as written to `LlmUsage.costMicroUsd`,
 * already including Phase 4's per-model `margin` by the time it reaches here
 * — see `run-llm.ts`'s `recordUsage`) into the number of **millicredits** to
 * debit:
 *
 * ```
 * charge = cost === 0
 *   ? 0
 *   : max(MIN_CHARGE_MILLICREDITS, ceil(cost * CREDIT_SUBUNITS / CREDIT_COST_MICRO_USD))
 * ```
 *
 * Two things are load-bearing here, not incidental:
 *
 * 1. **The `cost === 0` carve-out runs before the floor, unconditionally.**
 *    A zero-cost row does not mean a free call — it means the provider or
 *    provider returned usage we couldn't read, which `recordUsage` already
 *    logs as an error (`packages/ai/src/run-llm.ts`). Today those rows
 *    charge nothing; an unconditional floor would bill a credit for our own
 *    instrumentation failure and, worse, make a metering outage look like
 *    revenue. Fix the metering; never monetize the gap.
 * 2. **The floor makes every call costing <= 1 credit cost exactly what it
 *    cost before Phase 3.** `ceil(CREDIT_COST_MICRO_USD * CREDIT_SUBUNITS /
 *    CREDIT_COST_MICRO_USD) === CREDIT_SUBUNITS === MIN_CHARGE_MILLICREDITS`,
 *    so the floor and the natural rounding agree exactly at the one-credit
 *    boundary — nothing below it is ever charged less than a full credit,
 *    same as the old whole-credit `ceil()`. Only calls costing *more* than
 *    one credit see finer rounding instead of the old markup; see
 *    `MIN_CHARGE_MILLICREDITS`'s doc comment in `plans.ts`.
 */
export function milliCreditsForCostMicroUsd(costMicroUsd: number): number {
  if (costMicroUsd === 0) return 0;
  const microUsdPerMilliCredit = CREDIT_COST_MICRO_USD / CREDIT_SUBUNITS;
  return Math.max(MIN_CHARGE_MILLICREDITS, Math.ceil(costMicroUsd / microUsdPerMilliCredit));
}

/**
 * Debit `milliCredits` from a profile's balance, drawn from
 * `subscriptionMilliBalance` first and only falling into
 * `topupMilliBalance` once that's exhausted (see the bucket-priority policy
 * on `BillingAccount`'s schema doc comment), clamped to never let the
 * *combined* balance go below zero — an atomic floor, not a
 * transaction/lock over multiple statements, though it still uses a lock
 * internally (see below):
 *
 * ```sql
 * fromSub   = LEAST(subscriptionMilliBalance, cost)
 * fromTopup = LEAST(topupMilliBalance, GREATEST(cost - fromSub, 0))
 * subscriptionMilliBalance -= fromSub
 * topupMilliBalance        -= fromTopup
 * ```
 *
 * The call already happened by the time this runs (this is the post-call
 * exact debit in `packages/ai/src/run-llm.ts`, wired in right after
 * `recordUsage()`), so the provider was already paid whether or not the
 * balance can cover it. The previous shape matched on `creditsBalance >=
 * credits` (pre-Phase-3 whole-credit column) and threw when it couldn't —
 * which `updateMany` turns into
 * *zero rows written*: the balance is left untouched and the caller's
 * log-and-swallow catch (same posture kept here — a debit failure must never
 * surface as a user-facing error) meant the user kept every credit while the
 * call still ran. Clamping to a floor of zero on the combined total instead
 * means a short balance always reaches zero rather than silently staying
 * wherever it was.
 *
 * `$queryRaw` (not `updateMany`) for two reasons: the `LEAST`/`GREATEST`
 * floor-and-split arithmetic on the write has no Prisma query-builder
 * equivalent (`decrement` only ever subtracts, it can't floor or split
 * across two columns), and computing the shortfall requires the *pre*-debit
 * balance, which `RETURNING` alone can't give — by the time a plain
 * `UPDATE ... RETURNING` clause evaluates, the row already reflects the new
 * value. The `before` CTE's `SELECT ... FOR UPDATE` takes the row lock up
 * front, inside the same statement, so a concurrent debit on the same
 * profile blocks until this one finishes and then reads the balance it left
 * behind — an atomic read-then-write with no window for two debits to race
 * past each other and drive the balance negative, same guarantee
 * `updateMany`'s conditional `WHERE` gave before, just expressed as a floor
 * instead of a gate.
 *
 * The shortfall (how far the call's real cost exceeded what the balance
 * could pay) is logged rather than discarded — Phase 1's other two fixes
 * (unaborted streams, usage recorded on throw) close the other two ways a
 * call could go unbilled, so a logged overrun here is now the *only*
 * remaining trace of a call that outran its balance; worth being loud about
 * until Phase 5's reserve/settle gate makes it structurally impossible.
 *
 * Phase 2 adds the other half of that trace: a `CreditTransaction` row,
 * written via `tx.creditTransaction.create` inside the same `$transaction`
 * as the raw balance update, so the two either both land or neither does.
 * Before this, `prisma.creditTransaction.create` was only ever called for
 * grants (`sync.ts`'s `setCreditsBalance`) — the ledger recorded credits in
 * and never out, so a balance could never be reconstructed by summing it,
 * only trusted at face value. `milliAmount` is the *actual* millicredits
 * removed (`row.balanceBefore - row.balanceAfter`), not the amount requested — on a
 * clamped/short debit those differ, and the gap is the same shortfall
 * already logged above, folded into `note` so it survives independently of
 * logs, which don't have the ledger's retention.
 *
 * No backfill: no historical debit data exists to backfill from (P5 in the
 * plan), so a profile's ledger only reconstructs its balance from this
 * commit forward — the first row's `note` is the only marker of that epoch,
 * there being no dedicated epoch table to stamp instead.
 */
async function debitLocked(
  tx: Prisma.TransactionClient,
  profileId: string,
  milliCredits: number,
  /**
   * `allowNegative` picks between two variants of the same locked
   * read-then-write. Default (`false`) is everything described above: the
   * combined total is floored at zero, never driven below it. `true` is for
   * `settleHold`'s extra-draw branch only — that draw is truing up the exact
   * cost of a call `reserveCredits` already let through (see that function's
   * doc comment on why a positive-but-insufficient balance no longer refuses
   * a call), so it has to be able to collect the *whole* shortfall, even
   * past zero, or the ledger would record a call as costing less than it
   * did. Skips both the `GREATEST`/floor and the `LEAST("topupBefore", …)`
   * cap on `fromTopup` for exactly that reason — `topupBefore` can already
   * be negative going in (a prior overdraft), and capping a draw at a
   * negative "at most this much available" would compute a negative
   * `fromTopup`, i.e. silently *refund* the profile instead of debiting it.
   * `fromSub` needs no equivalent change: `subscriptionMilliBalance` can
   * never go negative by construction (`reserveCredits` caps what it draws
   * from that bucket at what's actually there), so `LEAST("subBefore", …)`
   * stays correct either way.
   */
  { allowNegative = false }: { allowNegative?: boolean } = {},
): Promise<{ balanceBefore: number; balanceAfter: number } | null> {
  const [row] = allowNegative
    ? await tx.$queryRaw<{ balanceBefore: number; balanceAfter: number }[]>`
        WITH before AS (
          SELECT "subscriptionMilliBalance" AS "subBefore", "topupMilliBalance" AS "topupBefore"
          FROM "billing_account"
          WHERE "profileId" = ${profileId}
          FOR UPDATE
        ),
        calc AS (
          SELECT
            "subBefore", "topupBefore",
            LEAST("subBefore", ${milliCredits}) AS "fromSub",
            ${milliCredits} - LEAST("subBefore", ${milliCredits}) AS "fromTopup"
          FROM before
        )
        UPDATE "billing_account" AS b
        SET
          "subscriptionMilliBalance" = calc."subBefore" - calc."fromSub",
          "topupMilliBalance" = calc."topupBefore" - calc."fromTopup"
        FROM calc
        WHERE b."profileId" = ${profileId}
        RETURNING
          (calc."subBefore" + calc."topupBefore") AS "balanceBefore",
          (b."subscriptionMilliBalance" + b."topupMilliBalance") AS "balanceAfter"
      `
    : await tx.$queryRaw<{ balanceBefore: number; balanceAfter: number }[]>`
        WITH before AS (
          SELECT "subscriptionMilliBalance" AS "subBefore", "topupMilliBalance" AS "topupBefore"
          FROM "billing_account"
          WHERE "profileId" = ${profileId}
          FOR UPDATE
        ),
        calc AS (
          SELECT
            "subBefore", "topupBefore",
            LEAST("subBefore", ${milliCredits}) AS "fromSub",
            LEAST("topupBefore", GREATEST(${milliCredits} - LEAST("subBefore", ${milliCredits}), 0)) AS "fromTopup"
          FROM before
        )
        UPDATE "billing_account" AS b
        SET
          "subscriptionMilliBalance" = calc."subBefore" - calc."fromSub",
          "topupMilliBalance" = calc."topupBefore" - calc."fromTopup"
        FROM calc
        WHERE b."profileId" = ${profileId}
        RETURNING
          (calc."subBefore" + calc."topupBefore") AS "balanceBefore",
          (b."subscriptionMilliBalance" + b."topupMilliBalance") AS "balanceAfter"
      `;
  return row ?? null;
}

/**
 * Reserve `estimate` credits against a profile's balance before an LLM call
 * is made — the real gate as of Phase 5 (see D4/D6 in
 * docs/plans/credit-metering-hardening.md), replacing `assertLlmAllowed`'s
 * loose `balance > 0` check at the three `run-llm.ts` call sites.
 *
 * **The gate is `balance > 0`, not `balance >= estimate`.** It used to
 * require the whole estimate to fit before letting a call start — correct
 * as a spending cap, but it meant an account sitting on a few real, nonzero
 * credits (which every user-facing balance display reports as "you have
 * credits") could still have its next turn refused outright, with no
 * message ever reaching the model. That's confusing in a way a hard zero
 * isn't: the account *looks* fundable right up until the reservation that
 * needs to prove otherwise. The gate that matters is the same one
 * `canUseLlm`/`getEntitlements` already show the user — is there anything
 * left at all — so this checks the same thing: any positive balance reserves
 * the *full* estimate and lets the call run, even past what's actually
 * there. The balance the call leaves behind can be negative; the next call
 * after it can't get in (this same `> 0` check refuses it), so a
 * negative balance always self-corrects to "blocked" rather than compounding
 * across turns. See `Entitlements.creditsBalance`'s doc comment for how that
 * negative number gets clamped to zero everywhere a user sees it.
 *
 * Same subscription-first split as `debitLocked`, but the `FOR UPDATE` CTE's
 * row lock is what makes this safe now, not the `WHERE` guard: two
 * concurrent reservations on the same profile can't both read the same
 * pre-reservation balance and both let a call through the instant after the
 * one that actually zeroed the account — the second one blocks until the
 * first commits, then sees the (possibly already non-positive) balance it
 * left behind.
 *
 * The exact split (`fromSub`/`fromTopup`) is recorded on the `CreditHold`
 * row, not just applied to the balance and forgotten — `settleHold`/
 * `releaseHold` need it later to refund into the *same* buckets this
 * reservation actually drew from (topup-first on the way back), which the
 * balance state alone can no longer tell them once other grants/debits have
 * happened in between. See `CreditHold.fromSubscriptionMilli`'s doc comment.
 *
 * `feature` is `@repo/ai`'s `Feature` type, kept as a plain `string` param
 * here for the same reason `CreditHold.feature` is a plain column — this
 * package has no dependency on `@repo/ai`.
 *
 * Throws `UsageLimitError` both when there's no `BillingAccount` row at all
 * and when the balance is already at or below zero — `reserveCredits`
 * (unlike `debitCredits`) has no already-spent call to account for either
 * way, so there's no reason to distinguish the two failure modes for the
 * caller.
 */
export async function reserveCredits(
  profileId: string,
  feature: string,
  estimateMilliCredits: number,
): Promise<string> {
  return await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<
      { fromSubscriptionMilli: number; fromTopupMilli: number; balanceBefore: number; balanceAfter: number }[]
    >`
      WITH before AS (
        SELECT "subscriptionMilliBalance" AS "subBefore", "topupMilliBalance" AS "topupBefore"
        FROM "billing_account"
        WHERE "profileId" = ${profileId}
        FOR UPDATE
      ),
      calc AS (
        SELECT
          "subBefore", "topupBefore",
          LEAST("subBefore", ${estimateMilliCredits}) AS "fromSub",
          ${estimateMilliCredits} - LEAST("subBefore", ${estimateMilliCredits}) AS "fromTopup"
        FROM before
      )
      UPDATE "billing_account" AS b
      SET
        "subscriptionMilliBalance" = calc."subBefore" - calc."fromSub",
        "topupMilliBalance" = calc."topupBefore" - calc."fromTopup"
      FROM calc
      WHERE b."profileId" = ${profileId}
        AND (calc."subBefore" + calc."topupBefore") > 0
      RETURNING
        calc."fromSub" AS "fromSubscriptionMilli",
        calc."fromTopup" AS "fromTopupMilli",
        (calc."subBefore" + calc."topupBefore") AS "balanceBefore",
        (b."subscriptionMilliBalance" + b."topupMilliBalance") AS "balanceAfter"
    `;

    if (!row) {
      throw new UsageLimitError();
    }

    const hold = await tx.creditHold.create({
      data: {
        profileId,
        feature,
        milliCredits: estimateMilliCredits,
        fromSubscriptionMilli: row.fromSubscriptionMilli,
        fromTopupMilli: row.fromTopupMilli,
      },
    });

    return hold.id;
  });
}

/**
 * Reconcile a hold against the call's actual cost: refund the difference if
 * the estimate held more than the call cost, or draw more — **unclamped**,
 * unlike `debitCredits`'s standalone use of `debitLocked` — if it cost more
 * than the estimate, then write the one `CreditTransaction` debit row for
 * this call, for the *actual* amount, and delete the hold. `reserveCredits`
 * intentionally writes no ledger row of its own (an estimate isn't a
 * spend), so this is the only ledger entry a held call ever produces.
 *
 * The extra-draw branch is unclamped on purpose: `reserveCredits` already
 * decided this call gets to run the moment the balance was any positive
 * number (see that function's doc comment), so truing it up to its real
 * cost here has to be able to collect the *whole* difference, including the
 * part past zero — clamping it would silently write off exactly the
 * overdraft `reserveCredits` chose to allow, understating what the account
 * actually owes.
 *
 * `adjustment = hold.credits - actualCredits` is signed both ways on
 * purpose: positive means refund, negative means an extra draw is needed —
 * but unlike the single-balance version this replaced, the two directions
 * are no longer symmetric enough to share one SQL statement, because they
 * refund/draw from the two buckets in *opposite* priority order (see
 * `BillingAccount`'s schema doc comment):
 *
 * - **Refund** (adjustment > 0): goes to `topupMilliBalance` first, then
 *   `subscriptionMilliBalance` — i.e. exactly reversing reservation's
 *   subscription-first draw, using `hold.fromSubscriptionMilli`/
 *   `fromTopupMilli` (recorded at reserve time) as the cap on each bucket's
 *   refund, so a partial refund can never put more back into a bucket than
 *   this specific hold ever took from it. A refund never needs a floor (the
 *   balance only ever grows), so this is a plain `increment` — no lock
 *   needed, same reasoning `releaseHold` already documents for why a pure
 *   addition can't race unsafely.
 * - **Extra draw** (adjustment < 0): a fresh subscription-first debit for
 *   the shortfall, via the same locked `debitLocked` helper `debitCredits`
 *   uses — but with `allowNegative: true` (see that parameter's doc comment)
 *   so it can push the balance past zero instead of clamping there.
 *   Deliberately NOT drawn preferentially from whichever bucket the
 *   original estimate came from, since this is a new debit decision, not an
 *   unwind of the old one.
 *
 * The ledger `amount` is the credits actually removed across *both* steps of
 * this call (`reserveCredits`'s debit plus this settle's adjustment) —
 * `hold.credits - (balanceAfter - balanceBefore)` — not `actualCredits`
 * itself, for the same reason `debitCredits` logs `balanceBefore -
 * balanceAfter` rather than the requested amount: the two are always equal
 * on this unclamped path now (nothing caps what the extra draw collects), so
 * `shortfall` below should never actually fire out of this branch — it's
 * kept as the same defensive computation `debitCredits` uses, in case a
 * future caller of `debitLocked` reintroduces a clamp.
 *
 * A hold that no longer exists (already settled, or already swept by
 * `sweepStaleHolds`) is treated as a no-op rather than an error — a caller
 * retrying after a transient failure (network blip between the call
 * finishing and this running) must not double-settle.
 */
export async function settleHold(holdId: string, actualMilliCredits: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const hold = await tx.creditHold.findUnique({ where: { id: holdId } });
    if (!hold) return;

    const adjustment = hold.milliCredits - actualMilliCredits;

    let balanceBefore: number;
    let balanceAfter: number;

    if (adjustment >= 0) {
      // Refund — topup-first, capped by what this hold actually drew from
      // each bucket. Never clamped (a refund only ever adds), so no lock and
      // no shortfall is possible on this branch.
      const refundToTopup = Math.min(adjustment, hold.fromTopupMilli);
      const refundToSub = adjustment - refundToTopup;
      const updated = await tx.billingAccount.update({
        where: { profileId: hold.profileId },
        data: {
          subscriptionMilliBalance: { increment: refundToSub },
          topupMilliBalance: { increment: refundToTopup },
        },
      });
      balanceAfter = updated.subscriptionMilliBalance + updated.topupMilliBalance;
      balanceBefore = balanceAfter - adjustment;
    } else {
      const locked = await debitLocked(tx, hold.profileId, -adjustment, { allowNegative: true });
      if (!locked) {
        // The hold exists but its BillingAccount doesn't — shouldn't happen
        // (a hold can only have been created against a real account), but
        // throwing here leaves the hold in place for the sweeper rather than
        // deleting it with nothing settled, per the "never lose a hold
        // silently" posture the rest of this file follows.
        throw new Error(
          `settleHold: no BillingAccount for profile ${hold.profileId} — hold ${holdId} left for the sweeper`,
        );
      }
      balanceBefore = locked.balanceBefore;
      balanceAfter = locked.balanceAfter;
    }

    const actualDebit = hold.milliCredits + balanceBefore - balanceAfter;
    const shortfall = actualMilliCredits - actualDebit;

    if (actualDebit > 0) {
      await tx.creditTransaction.create({
        data: {
          profileId: hold.profileId,
          type: "debit",
          milliAmount: -actualDebit,
          milliBalanceAfter: balanceAfter,
          note:
            shortfall > 0
              ? `call cost ${actualMilliCredits}, only ${actualDebit} could be collected (short ${shortfall})`
              : null,
        },
      });
    }

    await tx.creditHold.delete({ where: { id: holdId } });
  });
}

/**
 * Return a hold's full estimate to the balance with no ledger row — used on
 * any failure path that didn't spend anything (a call that errored before
 * the provider was billed, or `sweepStaleHolds` reclaiming a hold whose
 * process died mid-call). No ledger row because nothing was spent: writing
 * one would say a call happened when it didn't, which is exactly the kind of
 * entry that makes support unable to trust `SUM(amount)`.
 *
 * Returns into the exact same buckets `reserveCredits` drew from
 * (`hold.fromSubscriptionMilli`/`fromTopupMilli`) — a full, symmetric
 * unwind, unlike `settleHold`'s refund branch which only returns *part* of
 * the hold and so has to prioritize topup first (see that function's doc
 * comment).
 *
 * A plain additive `increment` (no `GREATEST` floor, no row lock) is enough
 * here — unlike `debitCredits`/`settleHold`, a release only ever adds credits
 * back, so there's no floor to race past and no way for two concurrent
 * releases of the *same* hold to over-refund (the hold row is deleted in the
 * same transaction, and the second call's `findUnique` finds nothing).
 */
export async function releaseHold(holdId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const hold = await tx.creditHold.findUnique({ where: { id: holdId } });
    if (!hold) return;

    await tx.billingAccount.updateMany({
      where: { profileId: hold.profileId },
      data: {
        subscriptionMilliBalance: { increment: hold.fromSubscriptionMilli },
        topupMilliBalance: { increment: hold.fromTopupMilli },
      },
    });

    await tx.creditHold.delete({ where: { id: holdId } });
  });
}

/**
 * Releases every hold older than `olderThanMinutes` — the sweeper for holds
 * whose process died mid-call (crash, deploy, timeout) before it could
 * settle or release its own hold. Run from a cron
 * (`apps/web/app/api/cron/credit-hold-sweep`), not from request handlers.
 *
 * Each stale hold is released independently (its own transaction, via
 * `releaseHold`) rather than in one batch transaction, so one hold whose
 * `BillingAccount` has since vanished doesn't roll back the release of every
 * other stale hold in the same run — logged and skipped instead, left for
 * the next run.
 */
export async function sweepStaleHolds(olderThanMinutes: number): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
  const stale = await prisma.creditHold.findMany({
    where: { createdAt: { lt: cutoff } },
    select: { id: true },
  });

  let released = 0;
  for (const hold of stale) {
    try {
      await releaseHold(hold.id);
      released++;
    } catch (err) {
      console.error(`[billing] sweepStaleHolds: failed to release hold ${hold.id}`, err);
    }
  }

  return released;
}

export async function debitCredits(profileId: string, milliCredits: number): Promise<void> {
  if (milliCredits <= 0) return;

  await prisma.$transaction(async (tx) => {
    const row = await debitLocked(tx, profileId, milliCredits);

    if (!row) {
      // No `BillingAccount` row for this profile at all — distinct from an
      // insufficient balance, and not something clamping can fix.
      throw new UsageLimitError();
    }

    const shortfall = milliCredits - row.balanceBefore;
    if (shortfall > 0) {
      console.error(
        `[billing] debit of ${milliCredits} millicredits exceeded profile ${profileId}'s balance of ${row.balanceBefore} by ${shortfall} — clamped to 0, call already ran`,
      );
    }

    // `actualDebit` (not `milliCredits`) is what the ledger must record: on a
    // clamped debit it's smaller than what was requested, and a row that
    // claimed the requested amount would make `milliBalanceAfter`
    // unreconcilable against `SUM(milliAmount)` — exactly the audit gap this
    // transaction exists to close.
    const actualDebit = row.balanceBefore - row.balanceAfter;
    await tx.creditTransaction.create({
      data: {
        profileId,
        type: "debit",
        milliAmount: -actualDebit,
        milliBalanceAfter: row.balanceAfter,
        note:
          shortfall > 0
            ? `requested ${milliCredits}, balance only covered ${actualDebit} (short ${shortfall})`
            : null,
      },
    });
  });
}

/**
 * Deep wrapper for actions that spend credits. Automates the reserve-settle
 * lifecycle structurally. Executes `reserveCredits`, calls the action with
 * the holdId, and ensures the hold is released if the action throws or
 * finishes without settling (e.g. a stream abort or early exit before usage
 * recording).
 */
export async function withCreditReservation<T>(
  profileId: string,
  feature: string,
  estimateMilliCredits: number,
  action: (holdId: string) => Promise<T>,
): Promise<T> {
  const holdId = await reserveCredits(profileId, feature, estimateMilliCredits);
  try {
    return await action(holdId);
  } finally {
    // If the action successfully settled the hold (e.g. inside recordUsage),
    // the row is already gone. releaseHold ignores missing holds natively,
    // so this is safe to call unconditionally. It only acts if the hold
    // was left orphaned (on error, or zero-cost exit).
    try {
      await releaseHold(holdId);
    } catch (err) {
      console.error(`[billing] withCreditReservation: failed to safely release orphaned hold ${holdId}`, err);
    }
  }
}
