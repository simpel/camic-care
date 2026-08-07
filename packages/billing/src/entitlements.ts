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
   * `BillingAccount.creditMilliBalance` (Phase 3's internal millicredit
   * precision, see `CREDIT_SUBUNITS`). Floored rather than rounded so this
   * never claims a credit is available that a call can't actually spend
   * (`MIN_CHARGE_MILLICREDITS` is a full credit, so any real charge needs at
   * least one whole credit's worth of millicredits). See
   * `CREDIT_COST_MICRO_USD` for what one credit costs us at provider rates. */
  creditsBalance: number;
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
 * Reads `BillingAccount.creditMilliBalance` directly — no `LlmUsage`
 * aggregation on this path. `LlmUsage` rows are still written for
 * cost-tracking/admin visibility (see `getUsageCostSummary`/
 * `getUsageCostByProfile` in `@repo/db`'s `queries/usage.ts`, and
 * `/admin/billing`); they just no longer feed this gate.
 *
 * There's no free/paid feature split: every user can use every feature.
 * `canUseLlm` is the **only** gate left, and it's purely a credits check —
 * see `debitCredits`/`milliCreditsForCostMicroUsd` below for how the balance
 * is spent. `Entitlements.creditsBalance` is whole credits, floored down from
 * the raw millicredit balance — see that field's doc comment.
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
  const creditMilliBalance = billingAccount?.creditMilliBalance ?? 0;
  // Gate on the raw millicredit balance, not the floored whole-credit display
  // number: a balance of, say, 400 millicredits floors to "0 credits" for
  // display, but the two must agree on whether *any* spend is possible. They
  // do here, because MIN_CHARGE_MILLICREDITS (a full credit) means no real
  // call can ever be charged less than CREDIT_SUBUNITS millicredits — so
  // `creditMilliBalance > 0` and `creditsBalance > 0` only disagree on a
  // sub-credit remainder that no call could spend anyway.
  const canUseLlm = creditMilliBalance > 0;
  const creditsBalance = Math.floor(creditMilliBalance / CREDIT_SUBUNITS);
  const limitReason: Entitlements["limitReason"] = canUseLlm ? "none" : "no_credits";

  return {
    status,
    periodStart,
    periodEnd,
    creditsBalance,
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
 *    gateway returned usage we couldn't read, which `recordUsage` already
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
 * Debit `milliCredits` from a profile's `BillingAccount.creditMilliBalance`,
 * clamped to never go below zero — an atomic floor, not a transaction/lock:
 *
 * ```sql
 * UPDATE billing_account
 * SET "creditMilliBalance" = GREATEST("creditMilliBalance" - :cost, 0)
 * WHERE "profileId" = :id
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
 * call still ran. Clamping to `GREATEST(..., 0)` instead means a short
 * balance always reaches zero rather than silently staying wherever it was.
 *
 * `$queryRaw` (not `updateMany`) for two reasons: `GREATEST` on the write has
 * no Prisma query-builder equivalent (`decrement` only ever subtracts, it
 * can't floor the result), and computing the shortfall requires the
 * *pre*-debit balance, which `RETURNING` alone can't give — by the time a
 * plain `UPDATE ... RETURNING` clause evaluates, the row already reflects
 * the new value. The `before` CTE's `SELECT ... FOR UPDATE` takes the row
 * lock up front, inside the same statement, so a concurrent debit on the
 * same profile blocks until this one finishes and then reads the balance it
 * left behind — an atomic read-then-write with no window for two debits to
 * race past each other and drive the balance negative, same guarantee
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
/**
 * Reserve `estimate` credits against a profile's balance before an LLM call
 * is made — the real gate as of Phase 5 (see D4/D6 in
 * docs/plans/credit-metering-hardening.md), replacing `assertLlmAllowed`'s
 * loose `balance > 0` check at the three `run-llm.ts` call sites. The old
 * check let one credit authorize a call costing fifty; this can't, because
 * the estimate itself has to fit the balance before the call is allowed to
 * start.
 *
 * Same shape as `debitCredits`'s raw-SQL floor, but conditional rather than
 * clamping: the `WHERE ... before."balanceBefore" >= estimate` guard means
 * the `UPDATE` matches zero rows (and the balance is left untouched) when
 * the balance can't cover the estimate, instead of driving it negative. The
 * `FOR UPDATE` CTE takes the row lock up front so two concurrent reservations
 * on the same profile can't both read the same pre-reservation balance and
 * both succeed past what the account can actually cover.
 *
 * `feature` is `@repo/ai`'s `Feature` type, kept as a plain `string` param
 * here for the same reason `CreditHold.feature` is a plain column — this
 * package has no dependency on `@repo/ai`.
 *
 * Throws `UsageLimitError` both when there's no `BillingAccount` row at all
 * and when the balance is simply short — `reserveCredits` (unlike
 * `debitCredits`) has no already-spent call to account for either way, so
 * there's no reason to distinguish the two failure modes for the caller.
 */
export async function reserveCredits(
  profileId: string,
  feature: string,
  estimateMilliCredits: number,
): Promise<string> {
  return await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ balanceBefore: number; balanceAfter: number }[]>`
      WITH before AS (
        SELECT "creditMilliBalance" AS "balanceBefore"
        FROM "billing_account"
        WHERE "profileId" = ${profileId}
        FOR UPDATE
      )
      UPDATE "billing_account" AS b
      SET "creditMilliBalance" = before."balanceBefore" - ${estimateMilliCredits}
      FROM before
      WHERE b."profileId" = ${profileId} AND before."balanceBefore" >= ${estimateMilliCredits}
      RETURNING before."balanceBefore", b."creditMilliBalance" AS "balanceAfter"
    `;

    if (!row) {
      throw new UsageLimitError();
    }

    const hold = await tx.creditHold.create({
      data: { profileId, feature, milliCredits: estimateMilliCredits },
    });

    return hold.id;
  });
}

/**
 * Reconcile a hold against the call's actual cost: refund the difference if
 * the estimate held more than the call cost, or top up (floored at zero,
 * same as `debitCredits`) if it cost more than the estimate — then write the
 * one `CreditTransaction` debit row for this call, for the *actual* amount,
 * and delete the hold. `reserveCredits` intentionally writes no ledger row of
 * its own (an estimate isn't a spend), so this is the only ledger entry a
 * held call ever produces.
 *
 * `adjustment = hold.credits - actualCredits` is signed both ways on
 * purpose: positive means refund (the balance only ever grows, so
 * `GREATEST` is a no-op there), negative means top-up (where the floor can
 * engage) — one `UPDATE ... SET ... = GREATEST(before + adjustment, 0)`
 * covers both directions without a branch, mirroring `debitCredits`'s floor.
 *
 * The ledger `amount` is the credits actually removed across *both* steps of
 * this call (`reserveCredits`'s debit plus this settle's adjustment) —
 * `hold.credits - (balanceAfter - balanceBefore)` — not `actualCredits`
 * itself, for the same reason `debitCredits` logs `balanceBefore -
 * balanceAfter` rather than the requested amount: on an unclamped settle the
 * two are equal, but a top-up clamped by an exhausted balance must record
 * what was actually taken, or `balanceAfter` stops reconciling against
 * `SUM(amount)`.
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

    const [row] = await tx.$queryRaw<{ balanceBefore: number; balanceAfter: number }[]>`
      WITH before AS (
        SELECT "creditMilliBalance" AS "balanceBefore"
        FROM "billing_account"
        WHERE "profileId" = ${hold.profileId}
        FOR UPDATE
      )
      UPDATE "billing_account" AS b
      SET "creditMilliBalance" = GREATEST(before."balanceBefore" + ${adjustment}, 0)
      FROM before
      WHERE b."profileId" = ${hold.profileId}
      RETURNING before."balanceBefore", b."creditMilliBalance" AS "balanceAfter"
    `;

    if (!row) {
      // The hold exists but its BillingAccount doesn't — shouldn't happen (a
      // hold can only have been created against a real account), but
      // throwing here leaves the hold in place for the sweeper rather than
      // deleting it with nothing settled, per the "never lose a hold
      // silently" posture the rest of this file follows.
      throw new Error(
        `settleHold: no BillingAccount for profile ${hold.profileId} — hold ${holdId} left for the sweeper`,
      );
    }

    const actualDebit = hold.milliCredits + row.balanceBefore - row.balanceAfter;
    const shortfall = actualMilliCredits - actualDebit;

    if (actualDebit > 0) {
      await tx.creditTransaction.create({
        data: {
          profileId: hold.profileId,
          type: "debit",
          milliAmount: -actualDebit,
          milliBalanceAfter: row.balanceAfter,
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
      data: { creditMilliBalance: { increment: hold.milliCredits } },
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
    const [row] = await tx.$queryRaw<{ balanceBefore: number; balanceAfter: number }[]>`
      WITH before AS (
        SELECT "creditMilliBalance" AS "balanceBefore"
        FROM "billing_account"
        WHERE "profileId" = ${profileId}
        FOR UPDATE
      )
      UPDATE "billing_account" AS b
      SET "creditMilliBalance" = GREATEST(before."balanceBefore" - ${milliCredits}, 0)
      FROM before
      WHERE b."profileId" = ${profileId}
      RETURNING before."balanceBefore", b."creditMilliBalance" AS "balanceAfter"
    `;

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
