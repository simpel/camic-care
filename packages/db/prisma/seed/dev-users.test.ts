import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression tests for the ways this seed used to leave dev users in a state a
 * real signup can't reach.
 *
 * 1. **No `BillingAccount`.** The billing block was gated on `user.tierId`,
 *    which only the generated per-tier users had — so all five base dev users
 *    had no row at all. `BillingAccount` is the only place credits live, so
 *    they had `canUseLlm: false` and every AI feature blocked, and a credit
 *    top-up bought by one of them had nowhere to write the credits (see
 *    packages/billing/src/topup.ts).
 * 2. **Collapsed per-tier users.** Their id was derived from the tier *name*,
 *    and every tier in the Stripe account is called "Usage credits" — so all
 *    of them upserted over one another and only a single tiered dev user
 *    survived, holding whichever tier sorted last.
 * 3. **No invite, so no access.** Access is derived from `InviteCode`, not a
 *    flag on `User` (see src/queries/invites.ts's `hasAccess`), and seeded
 *    users bypass the `user.create.before` hook that consumes a real signup's
 *    invite — so every dev user was blocked at the app-access gate and
 *    redirected to /waitlist on its first page load.
 */

const prisma = {
  priceTier: { findMany: vi.fn() },
  user: { upsert: vi.fn() },
  billingAccount: { upsert: vi.fn(), update: vi.fn() },
  subscription: { upsert: vi.fn() },
  creditTransaction: { create: vi.fn() },
  inviteCode: { upsert: vi.fn() },
  waitlistEntry: { upsert: vi.fn() },
};

vi.mock("../../src/index", () => ({ prisma }));

const { seedDevUsers } = await import("./dev-users");

/** Mirrors the real catalog, name collision and all. */
const FREE_TIER = { id: "tier_free", name: "Usage credits", unitAmountCents: 0, credits: 20 };
const PAID_TIERS = [
  { id: "tier_199", name: "Usage credits", unitAmountCents: 199, credits: 100 },
  { id: "tier_499", name: "Usage credits", unitAmountCents: 499, credits: 500 },
  { id: "tier_799", name: "Usage credits", unitAmountCents: 799, credits: 1000 },
];

/** Base users that get the full treatment — invite, billing, history. */
const BASE_USER_IDS = [
  "dev-seed-user",
  "dev-seed-admin",
  "dev-seed-poweruser",
  "dev-seed-quiet",
  "dev-seed-new",
];

/** The deliberately-uninvited one, which gets none of it. */
const BLOCKED_USER_ID = "dev-seed-blocked";

/** Every `user.upsert` id the seed wrote, in order. */
function upsertedUserIds(): string[] {
  return prisma.user.upsert.mock.calls.map((call) => call[0].where.id);
}

/** Every profile a `BillingAccount` was upserted for. */
function billedProfileIds(): string[] {
  return prisma.billingAccount.upsert.mock.calls.map((call) => call[0].where.profileId);
}

function subscriptionFor(profileId: string) {
  return prisma.subscription.upsert.mock.calls.find((call) => call[0].where.profileId === profileId)?.[0];
}

function inviteFor(userId: string) {
  return prisma.inviteCode.upsert.mock.calls.find((call) => call[0].where.id === `invite-${userId}`)?.[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  prisma.priceTier.findMany.mockResolvedValue([FREE_TIER, ...PAID_TIERS]);
  prisma.user.upsert.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    id: where.id,
    profileId: `prof_${where.id}`,
  }));
  // A fresh account: nothing granted yet, so the grant below should fire.
  prisma.billingAccount.upsert.mockImplementation(
    async ({ where }: { where: { profileId: string } }) => ({
      profileId: where.profileId,
      subscriptionMilliBalance: 0,
    }),
  );
  prisma.inviteCode.upsert.mockImplementation(
    async ({ where, create }: { where: { id: string }; create: { consumedAt: Date } }) => ({
      id: where.id,
      consumedAt: create.consumedAt,
    }),
  );
});

describe("BillingAccount coverage", () => {
  it("creates one for every dev user, not just the tiered ones", async () => {
    await seedDevUsers();

    const withAccess = upsertedUserIds().filter((id) => id !== BLOCKED_USER_ID);
    expect(billedProfileIds()).toEqual(withAccess.map((id) => `prof_${id}`));
    for (const id of BASE_USER_IDS) {
      expect(billedProfileIds()).toContain(`prof_${id}`);
    }
  });

  it("enrolls base dev users on the $0 tier, so they start with usable credits", async () => {
    await seedDevUsers();

    expect(subscriptionFor("prof_dev-seed-user")?.create).toMatchObject({
      tierId: FREE_TIER.id,
      status: "active",
    });
    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: {
        profileId: "prof_dev-seed-user",
        type: "grant",
        milliAmount: FREE_TIER.credits * 1000,
        milliBalanceAfter: FREE_TIER.credits * 1000,
        note: `Initial grant for tier: ${FREE_TIER.name}`,
      },
    });
  });

  it("still creates the account when there is no $0 tier to enroll into", async () => {
    // An account with no credits is a state the app handles; an account that
    // doesn't exist is the one that breaks a top-up purchase.
    prisma.priceTier.findMany.mockResolvedValue(PAID_TIERS);

    await seedDevUsers();

    for (const id of BASE_USER_IDS) {
      expect(billedProfileIds()).toContain(`prof_${id}`);
      expect(subscriptionFor(`prof_${id}`)).toBeUndefined();
    }
  });
});

describe("per-tier dev users", () => {
  it("gives each paid tier its own user instead of collapsing them onto one name-derived id", async () => {
    await seedDevUsers();

    const ids = upsertedUserIds();
    expect(ids).toContain("dev-seed-tier-199");
    expect(ids).toContain("dev-seed-tier-499");
    expect(ids).toContain("dev-seed-tier-799");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("skips the $0 tier, which the base users already cover", async () => {
    await seedDevUsers();

    expect(upsertedUserIds()).not.toContain("dev-seed-tier-0");
    expect(upsertedUserIds()).toHaveLength(BASE_USER_IDS.length + 1 + PAID_TIERS.length);
  });

  it("grants each paid tier's own credit allotment", async () => {
    await seedDevUsers();

    expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "prof_dev-seed-tier-799", milliAmount: 1000 * 1000 }),
    });
  });
});

describe("app access", () => {
  it("gives every dev user a consumed invite, so none of them are blocked at the access gate", async () => {
    await seedDevUsers();

    const userIds = upsertedUserIds().filter((id) => id !== BLOCKED_USER_ID);
    expect(prisma.inviteCode.upsert).toHaveBeenCalledTimes(userIds.length);
    for (const userId of userIds) {
      // `hasAccess` returns true on a consumed code for that email — anything
      // less (a code that's revoked, expired, or simply absent) sends the user
      // to /waitlist instead of into the app.
      expect(inviteFor(userId)?.create).toMatchObject({
        consumedByUserId: userId,
        revokedAt: null,
        expiresAt: null,
      });
      expect(inviteFor(userId)?.create.consumedAt).toBeInstanceOf(Date);
    }
  });

  it("links each invite to a waiting-list entry, so /admin/waitinglist shows the account as invited", async () => {
    await seedDevUsers();

    for (const call of prisma.user.upsert.mock.calls) {
      const { id } = call[0].where;
      if (id === BLOCKED_USER_ID) continue;
      const { email } = call[0].create;
      const entry = prisma.waitlistEntry.upsert.mock.calls.find(
        (entryCall) => entryCall[0].where.email === email,
      )?.[0];
      expect(entry?.create.inviteCodeId).toBe(`invite-${id}`);
    }
  });

  it("leaves the one blocked dev user with no invite and no billing account", async () => {
    // The switcher's way into the signed-in-but-uninvited state /waitlist's
    // join button exists for. A real blocked signup has neither row.
    await seedDevUsers();

    expect(upsertedUserIds()).toContain(BLOCKED_USER_ID);
    expect(inviteFor(BLOCKED_USER_ID)).toBeUndefined();
    expect(billedProfileIds()).not.toContain(`prof_${BLOCKED_USER_ID}`);
  });

  it("keys the invite on the user id, so a reseed updates it instead of minting another code", async () => {
    await seedDevUsers();

    const ids = prisma.inviteCode.upsert.mock.calls.map((call) => call[0].where.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("invite-dev-seed-user");
  });
});

describe("reseeding", () => {
  it("doesn't stack a duplicate grant ledger row when the balance is already at the tier's allotment", async () => {
    // The balance write is a SET and safely repeatable; the ledger row is an
    // insert, so without the guard every reseed added another "grant" per
    // user and the billing page's chart drifted further from reality.
    prisma.priceTier.findMany.mockResolvedValue([FREE_TIER]);
    prisma.billingAccount.upsert.mockImplementation(
      async ({ where }: { where: { profileId: string } }) => ({
        profileId: where.profileId,
        subscriptionMilliBalance: FREE_TIER.credits * 1000,
      }),
    );

    await seedDevUsers();

    expect(prisma.billingAccount.upsert).toHaveBeenCalledTimes(BASE_USER_IDS.length);
    expect(prisma.subscription.upsert).toHaveBeenCalledTimes(BASE_USER_IDS.length);
    expect(prisma.creditTransaction.create).not.toHaveBeenCalled();
    expect(prisma.billingAccount.update).not.toHaveBeenCalled();
  });
});
