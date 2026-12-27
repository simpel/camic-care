import { beforeEach, describe, expect, it, vi } from "vitest";

const checkoutSessionsCreate = vi.fn();
const subscriptionsUpdate = vi.fn();
const subscriptionSchedulesCreate = vi.fn();
const subscriptionSchedulesUpdate = vi.fn();
const subscriptionSchedulesRetrieve = vi.fn();
const subscriptionSchedulesRelease = vi.fn();
const billingPortalConfigurationsList = vi.fn();
const billingPortalConfigurationsCreate = vi.fn();
const billingPortalSessionsCreate = vi.fn();

vi.mock("./stripe", () => ({
  getStripe: () => ({
    checkout: { sessions: { create: checkoutSessionsCreate } },
    subscriptions: { update: subscriptionsUpdate },
    subscriptionSchedules: {
      create: subscriptionSchedulesCreate,
      update: subscriptionSchedulesUpdate,
      retrieve: subscriptionSchedulesRetrieve,
      release: subscriptionSchedulesRelease,
    },
    billingPortal: {
      configurations: {
        list: billingPortalConfigurationsList,
        create: billingPortalConfigurationsCreate,
      },
      sessions: { create: billingPortalSessionsCreate },
    },
  }),
}));

const { createCheckoutSession, createTopUpCheckoutSession, switchTier, createPortalSession, resetPortalConfigurationCache } =
  await import("./checkout");

beforeEach(() => {
  vi.clearAllMocks();
  resetPortalConfigurationCache();
});

describe("createCheckoutSession", () => {
  it("stamps metadata.profileId on both the session and the subscription it creates", async () => {
    checkoutSessionsCreate.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/cs_1" });

    await createCheckoutSession({
      profileId: "prof_1",
      existingStripeCustomerId: null,
      fallbackEmail: "a@example.com",
      priceId: "price_200",
      successUrl: "https://app.example.com/checkout/return",
      cancelUrl: "https://app.example.com/profile/billing",
    });

    expect(checkoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        line_items: [{ price: "price_200", quantity: 1 }],
        metadata: { profileId: "prof_1" },
        subscription_data: { metadata: { profileId: "prof_1" } },
      }),
    );
  });

  it("reuses an existing Stripe customer instead of falling back to email, avoiding a duplicate Customer", async () => {
    checkoutSessionsCreate.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/cs_1" });

    await createCheckoutSession({
      profileId: "prof_1",
      existingStripeCustomerId: "cus_1",
      fallbackEmail: "a@example.com",
      priceId: "price_200",
      successUrl: "https://app.example.com/checkout/return",
      cancelUrl: "https://app.example.com/profile/billing",
    });

    const call = checkoutSessionsCreate.mock.calls[0]![0];
    expect(call.customer).toBe("cus_1");
    expect(call.customer_email).toBeUndefined();
  });

  it("falls back to customer_email when there is no existing Stripe customer", async () => {
    checkoutSessionsCreate.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/cs_1" });

    await createCheckoutSession({
      profileId: "prof_1",
      existingStripeCustomerId: null,
      fallbackEmail: "a@example.com",
      priceId: "price_200",
      successUrl: "https://app.example.com/checkout/return",
      cancelUrl: "https://app.example.com/profile/billing",
    });

    const call = checkoutSessionsCreate.mock.calls[0]![0];
    expect(call.customer).toBeUndefined();
    expect(call.customer_email).toBe("a@example.com");
  });
});

describe("createTopUpCheckoutSession", () => {
  const params = {
    profileId: "prof_1",
    existingStripeCustomerId: null,
    fallbackEmail: "buyer@example.com",
    priceId: "price_pack_100",
    creditPackId: "pack_100",
    credits: 100,
    successUrl: "https://app.test/checkout/return?session_id={CHECKOUT_SESSION_ID}&kind=topup",
    cancelUrl: "https://app.test/account/billing",
  };

  it("forces customer_creation so the completed session always carries a Stripe Customer", async () => {
    // The bug this pins down: Stripe defaults a `mode: "payment"` session to
    // `customer_creation: "if_required"`, and a plain card payment requires
    // nothing — so the session came back with `customer: null`,
    // `ensureBillingAccountFromCheckoutSession` no-opped, and a buyer with no
    // BillingAccount row had nowhere for the credits they'd paid for to land.
    checkoutSessionsCreate.mockResolvedValue({ id: "cs_topup_1" });

    await createTopUpCheckoutSession(params);

    expect(checkoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "payment",
        customer_email: "buyer@example.com",
        customer_creation: "always",
      }),
    );
  });

  it("reuses an existing Stripe customer instead of creating a second one", async () => {
    checkoutSessionsCreate.mockResolvedValue({ id: "cs_topup_2" });

    await createTopUpCheckoutSession({ ...params, existingStripeCustomerId: "cus_123" });

    const arg = checkoutSessionsCreate.mock.calls[0]![0];
    expect(arg.customer).toBe("cus_123");
    // `customer_creation` is invalid alongside an explicit `customer`, and
    // there's nothing to create anyway — the Customer already exists.
    expect(arg).not.toHaveProperty("customer_creation");
    expect(arg).not.toHaveProperty("customer_email");
  });

  it("stamps the grant metadata the webhook/return-page handlers read", async () => {
    checkoutSessionsCreate.mockResolvedValue({ id: "cs_topup_3" });

    await createTopUpCheckoutSession(params);

    expect(checkoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: { profileId: "prof_1", creditPackId: "pack_100", credits: "100" },
      }),
    );
  });
});

describe("switchTier", () => {
  it("upgrades immediately via subscriptions.update with create_prorations, replacing the price on the existing item", async () => {
    subscriptionsUpdate.mockResolvedValue({ id: "sub_1" });

    await switchTier({
      subscriptionId: "sub_1",
      currentItemId: "si_1",
      currentPriceId: "price_200",
      newPriceId: "price_400",
      direction: "upgrade",
    });

    expect(subscriptionsUpdate).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_1", price: "price_400" }],
      proration_behavior: "create_prorations",
    });
  });

  it("schedules a downgrade for period end via a two-phase SubscriptionSchedule instead of charging immediately", async () => {
    subscriptionSchedulesCreate.mockResolvedValue({
      id: "sub_sched_1",
      phases: [{ start_date: 1000, end_date: 2000 }],
    });
    subscriptionSchedulesUpdate.mockResolvedValue({ id: "sub_sched_1" });

    await switchTier({
      subscriptionId: "sub_1",
      currentItemId: "si_1",
      currentPriceId: "price_400",
      newPriceId: "price_200",
      direction: "downgrade",
    });

    expect(subscriptionSchedulesCreate).toHaveBeenCalledWith({ from_subscription: "sub_1" });
    expect(subscriptionSchedulesUpdate).toHaveBeenCalledWith("sub_sched_1", {
      phases: [
        { items: [{ price: "price_400", quantity: 1 }], start_date: 1000, end_date: 2000 },
        { items: [{ price: "price_200", quantity: 1 }] },
      ],
    });
  });

  it("throws if the created schedule has no phases, rather than silently updating nothing", async () => {
    subscriptionSchedulesCreate.mockResolvedValue({ id: "sub_sched_1", phases: [] });

    await expect(
      switchTier({
        subscriptionId: "sub_1",
        currentItemId: "si_1",
        currentPriceId: "price_400",
        newPriceId: "price_200",
        direction: "downgrade",
      }),
    ).rejects.toThrow(/no phases/);
    expect(subscriptionSchedulesUpdate).not.toHaveBeenCalled();
  });

  it("updates the already-attached schedule instead of creating a second one, on a repeat downgrade", async () => {
    subscriptionSchedulesRetrieve.mockResolvedValue({
      id: "sub_sched_1",
      phases: [{ start_date: 1000, end_date: 2000 }],
    });
    subscriptionSchedulesUpdate.mockResolvedValue({ id: "sub_sched_1" });

    await switchTier({
      subscriptionId: "sub_1",
      currentItemId: "si_1",
      currentPriceId: "price_400",
      newPriceId: "price_100",
      direction: "downgrade",
      existingScheduleId: "sub_sched_1",
    });

    expect(subscriptionSchedulesCreate).not.toHaveBeenCalled();
    expect(subscriptionSchedulesRetrieve).toHaveBeenCalledWith("sub_sched_1");
    expect(subscriptionSchedulesUpdate).toHaveBeenCalledWith("sub_sched_1", {
      phases: [
        { items: [{ price: "price_400", quantity: 1 }], start_date: 1000, end_date: 2000 },
        { items: [{ price: "price_100", quantity: 1 }] },
      ],
    });
  });

  it("releases a pending downgrade schedule before applying an immediate upgrade", async () => {
    subscriptionSchedulesRelease.mockResolvedValue({ id: "sub_sched_1", status: "released" });
    subscriptionsUpdate.mockResolvedValue({ id: "sub_1" });

    await switchTier({
      subscriptionId: "sub_1",
      currentItemId: "si_1",
      currentPriceId: "price_200",
      newPriceId: "price_400",
      direction: "upgrade",
      existingScheduleId: "sub_sched_1",
    });

    expect(subscriptionSchedulesRelease).toHaveBeenCalledWith("sub_sched_1");
    expect(subscriptionsUpdate).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_1", price: "price_400" }],
      proration_behavior: "create_prorations",
    });
  });
});

describe("createPortalSession", () => {
  it("uses the scoped configuration id when one already exists", async () => {
    billingPortalConfigurationsList.mockResolvedValue({
      data: [{ id: "bpc_1", metadata: { app_scope: "credits-billing-cancel-only" } }],
    });
    billingPortalSessionsCreate.mockResolvedValue({ id: "bps_1", url: "https://billing.stripe.com/bps_1" });

    await createPortalSession({ stripeCustomerId: "cus_1", returnUrl: "https://app.example.com/profile/billing" });

    expect(billingPortalConfigurationsCreate).not.toHaveBeenCalled();
    expect(billingPortalSessionsCreate).toHaveBeenCalledWith({
      customer: "cus_1",
      return_url: "https://app.example.com/profile/billing",
      configuration: "bpc_1",
    });
  });

  it("creates the scoped configuration with plan-switching disabled when none exists yet", async () => {
    billingPortalConfigurationsList.mockResolvedValue({ data: [] });
    billingPortalConfigurationsCreate.mockResolvedValue({ id: "bpc_new" });
    billingPortalSessionsCreate.mockResolvedValue({ id: "bps_1", url: "https://billing.stripe.com/bps_1" });

    await createPortalSession({ stripeCustomerId: "cus_1", returnUrl: "https://app.example.com/profile/billing" });

    expect(billingPortalConfigurationsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        features: expect.objectContaining({
          subscription_update: { enabled: false },
        }),
      }),
    );
    expect(billingPortalSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ configuration: "bpc_new" }),
    );
  });

  it("falls back to an unscoped Portal session instead of failing the request when configuration creation errors", async () => {
    billingPortalConfigurationsList.mockResolvedValue({ data: [] });
    billingPortalConfigurationsCreate.mockRejectedValue(new Error("no business_profile"));
    billingPortalSessionsCreate.mockResolvedValue({ id: "bps_1", url: "https://billing.stripe.com/bps_1" });

    const result = await createPortalSession({
      stripeCustomerId: "cus_1",
      returnUrl: "https://app.example.com/profile/billing",
    });

    expect(result.url).toBe("https://billing.stripe.com/bps_1");
    const call = billingPortalSessionsCreate.mock.calls[0]![0];
    expect(call.configuration).toBeUndefined();
  });
});
