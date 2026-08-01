import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = {
  billingAccount: { findUnique: vi.fn(), upsert: vi.fn() },
  subscription: { findUnique: vi.fn() },
  priceTier: { findFirst: vi.fn() },
};
const customersCreate = vi.fn();
const subscriptionsCreate = vi.fn();
const syncNewSubscriptionWithInitialGrant = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("./stripe", () => ({
  getStripe: () => ({
    customers: { create: customersCreate },
    subscriptions: { create: subscriptionsCreate },
  }),
}));
vi.mock("./sync", () => ({ syncNewSubscriptionWithInitialGrant }));

const { enrollFreeTier } = await import("./free-tier");

const FREE_TIER = { id: "tier_free", stripePriceId: "price_free", credits: 20, unitAmountCents: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  prisma.billingAccount.findUnique.mockResolvedValue(null);
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.priceTier.findFirst.mockResolvedValue(FREE_TIER);
  customersCreate.mockResolvedValue({ id: "cus_free_1" });
  subscriptionsCreate.mockResolvedValue({ id: "sub_free_1" });
  syncNewSubscriptionWithInitialGrant.mockResolvedValue("synced");
});

describe("enrollFreeTier", () => {
  it("creates a Stripe customer + $0 subscription and syncs it with the initial grant when a $0 PriceTier exists and the profile has nothing yet", async () => {
    await enrollFreeTier("prof_1", "a@example.com");

    expect(customersCreate).toHaveBeenCalledWith(
      expect.objectContaining({ email: "a@example.com", metadata: { profileId: "prof_1" } }),
    );
    expect(prisma.billingAccount.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileId: "prof_1" },
        create: { profileId: "prof_1", stripeCustomerId: "cus_free_1" },
      }),
    );
    expect(subscriptionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_free_1",
        items: [{ price: "price_free" }],
        metadata: { profileId: "prof_1" },
      }),
    );
    expect(syncNewSubscriptionWithInitialGrant).toHaveBeenCalledWith(
      { id: "sub_free_1" },
      expect.stringContaining("prof_1"),
    );
  });

  it("creates the Stripe customer with no email field when email is null (an anonymous guest profile)", async () => {
    await enrollFreeTier("prof_guest", null);

    const call = customersCreate.mock.calls[0]![0];
    expect(call.email).toBeUndefined();
    expect(call.metadata).toEqual({ profileId: "prof_guest" });
  });

  it("no-ops (no Stripe call) when the profile already has a BillingAccount", async () => {
    prisma.billingAccount.findUnique.mockResolvedValue({ id: "ba_1", profileId: "prof_1" });

    await enrollFreeTier("prof_1", "a@example.com");

    expect(customersCreate).not.toHaveBeenCalled();
    expect(subscriptionsCreate).not.toHaveBeenCalled();
    expect(syncNewSubscriptionWithInitialGrant).not.toHaveBeenCalled();
  });

  it("no-ops (no Stripe call) when the profile already has a Subscription", async () => {
    prisma.subscription.findUnique.mockResolvedValue({ id: "sub_1", profileId: "prof_1" });

    await enrollFreeTier("prof_1", "a@example.com");

    expect(customersCreate).not.toHaveBeenCalled();
    expect(subscriptionsCreate).not.toHaveBeenCalled();
    expect(syncNewSubscriptionWithInitialGrant).not.toHaveBeenCalled();
  });

  it("logs a warning and no-ops when no active $0 PriceTier is found", async () => {
    prisma.priceTier.findFirst.mockResolvedValue(null);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    await enrollFreeTier("prof_1", "a@example.com");

    expect(customersCreate).not.toHaveBeenCalled();
    expect(subscriptionsCreate).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("never throws — swallows a Stripe failure and logs it instead", async () => {
    customersCreate.mockRejectedValue(new Error("stripe is down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(enrollFreeTier("prof_1", "a@example.com")).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
