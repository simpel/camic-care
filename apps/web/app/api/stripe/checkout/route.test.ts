import { beforeEach, describe, expect, it, vi } from "vitest";

class KnownRequestError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const prisma = {
  billingAccount: { findUnique: vi.fn(), create: vi.fn() },
  subscription: { findUnique: vi.fn() },
};
const getEntitlements = vi.fn();
const customersCreate = vi.fn();
const checkoutSessionsCreate = vi.fn();
const getSession = vi.fn();

vi.mock("@repo/db", () => ({
  prisma,
  Prisma: { PrismaClientKnownRequestError: KnownRequestError },
}));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@repo/billing", () => ({
  getEntitlements,
  getBasePriceId: () => "price_base",
  getMeteredPriceId: () => "price_metered",
  getStripe: () => ({
    customers: { create: customersCreate },
    checkout: { sessions: { create: checkoutSessionsCreate } },
  }),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const { POST } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.STRIPE_AUTOMATIC_TAX;
  getSession.mockResolvedValue({
    user: { id: "user_1", email: "a@example.com", isAnonymous: false },
  });
  getEntitlements.mockResolvedValue({ paid: false });
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.billingAccount.findUnique.mockResolvedValue({ stripeCustomerId: "cus_1" });
  checkoutSessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/x" });
});

describe("access control", () => {
  it("rejects a signed-out request", async () => {
    getSession.mockResolvedValue(null);
    const res = await POST();
    expect(res.status).toBe(401);
  });

  it("rejects an anonymous session", async () => {
    getSession.mockResolvedValue({
      user: { id: "user_1", email: "a@example.com", isAnonymous: true },
    });
    const res = await POST();
    expect(res.status).toBe(403);
    expect(checkoutSessionsCreate).not.toHaveBeenCalled();
  });
});

describe("duplicate subscriptions", () => {
  /**
   * The regression this exists for: the route created a Checkout Session
   * unconditionally. A stale tab or a double-click bought a *second* live
   * subscription on the same customer — and since the local mirror is one row
   * per profile, the second overwrote the first, making the duplicate
   * invisible in-product while Stripe billed for both.
   */
  it("refuses to start a second checkout for an existing subscriber", async () => {
    getEntitlements.mockResolvedValue({ paid: true });
    prisma.subscription.findUnique.mockResolvedValue({ id: "sub_1", status: "active" });

    const res = await POST();

    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "already_subscribed" });
    expect(checkoutSessionsCreate).not.toHaveBeenCalled();
  });

  it("still allows checkout for a comped user who has no Stripe subscription", async () => {
    // paid via FreePaidTier, but no Subscription row — they may legitimately
    // want to convert to a real subscription.
    getEntitlements.mockResolvedValue({ paid: true });
    prisma.subscription.findUnique.mockResolvedValue(null);

    const res = await POST();

    expect(res.status).toBe(200);
    expect(checkoutSessionsCreate).toHaveBeenCalled();
  });
});

describe("session creation", () => {
  it("passes both prices, with quantity only on the non-metered one", async () => {
    await POST();

    expect(checkoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        customer: "cus_1",
        client_reference_id: "prof_1",
        line_items: [{ price: "price_base", quantity: 1 }, { price: "price_metered" }],
        subscription_data: { metadata: { profileId: "prof_1" } },
      }),
    );
  });

  it("puts the session id in success_url so the return can be reconciled", async () => {
    await POST();

    const args = checkoutSessionsCreate.mock.calls[0]![0];
    expect(args.success_url).toContain("session_id={CHECKOUT_SESSION_ID}");
  });

  it("omits tax parameters unless STRIPE_AUTOMATIC_TAX is enabled", async () => {
    await POST();

    const args = checkoutSessionsCreate.mock.calls[0]![0];
    expect(args.automatic_tax).toBeUndefined();
    expect(args.tax_id_collection).toBeUndefined();
  });

  it("enables Stripe Tax and address collection when configured", async () => {
    process.env.STRIPE_AUTOMATIC_TAX = "true";

    await POST();

    expect(checkoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        automatic_tax: { enabled: true },
        tax_id_collection: { enabled: true },
        billing_address_collection: "required",
        customer_update: { address: "auto", name: "auto" },
      }),
    );
  });
});

describe("billing account creation", () => {
  it("creates the Stripe customer with an idempotency key", async () => {
    prisma.billingAccount.findUnique.mockResolvedValueOnce(null);
    customersCreate.mockResolvedValue({ id: "cus_new" });
    prisma.billingAccount.create.mockResolvedValue({ stripeCustomerId: "cus_new" });

    await POST();

    expect(customersCreate).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { profileId: "prof_1" } }),
      { idempotencyKey: "billing-account:prof_1" },
    );
  });

  it("recovers by re-reading when it loses the create race", async () => {
    prisma.billingAccount.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ stripeCustomerId: "cus_winner" });
    customersCreate.mockResolvedValue({ id: "cus_loser" });
    prisma.billingAccount.create.mockRejectedValue(new KnownRequestError("P2002"));

    const res = await POST();

    expect(res.status).toBe(200);
    expect(checkoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: "cus_winner" }),
    );
  });
});
