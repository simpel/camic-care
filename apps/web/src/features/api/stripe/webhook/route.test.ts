import { beforeEach, describe, expect, it, vi } from "vitest";

class KnownRequestError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const prisma = {
  stripeWebhookEvent: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
};
const syncSubscriptionById = vi.fn();
const syncNewSubscriptionByIdWithInitialGrant = vi.fn();
const handleCheckoutSessionCompleted = vi.fn();
const handleSubscriptionUpdated = vi.fn();
const handleCatalogEvent = vi.fn();
const constructEventAsync = vi.fn();

// Mirrors the real CATALOG_SYNC_EVENTS set (packages/billing/src/catalog-sync.ts)
// closely enough for dispatch purposes — the route only ever checks membership.
const CATALOG_SYNC_EVENTS = new Set([
  "price.created",
  "price.updated",
  "price.deleted",
  "product.created",
  "product.updated",
  "product.deleted",
]);

vi.mock("@repo/db", () => ({
  prisma,
  Prisma: { PrismaClientKnownRequestError: KnownRequestError },
}));
vi.mock("@repo/billing", () => ({
  CATALOG_SYNC_EVENTS,
  getStripe: () => ({ webhooks: { constructEventAsync } }),
  handleCatalogEvent,
  handleCheckoutSessionCompleted,
  handleSubscriptionUpdated,
  syncSubscriptionById,
  syncNewSubscriptionByIdWithInitialGrant,
}));

const { POST } = await import("../../../../../app/api/stripe/webhook/route");

function request(body = "{}") {
  return new Request("https://example.com/api/stripe/webhook", {
    method: "POST",
    body,
    headers: { "stripe-signature": "sig_test" },
  });
}

// Default to a plain-sync event (`customer.subscription.deleted` routes
// through `syncSubscriptionById`, no credits side effect) so the
// handler-agnostic idempotency/failure tests below exercise the path they
// assert on. `customer.subscription.created` has its own grant-aware handler
// (`syncNewSubscriptionByIdWithInitialGrant`) and is covered explicitly.
function event(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_1",
    type: "customer.subscription.deleted",
    data: { object: { id: "sub_1" } },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  constructEventAsync.mockResolvedValue(event());
  prisma.stripeWebhookEvent.create.mockResolvedValue({});
  prisma.stripeWebhookEvent.update.mockResolvedValue({});
  prisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
  syncSubscriptionById.mockResolvedValue("synced");
  syncNewSubscriptionByIdWithInitialGrant.mockResolvedValue("synced");
  handleCheckoutSessionCompleted.mockResolvedValue("synced");
  handleSubscriptionUpdated.mockResolvedValue("synced");
  handleCatalogEvent.mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("signature handling", () => {
  it("rejects an unsigned request", async () => {
    const res = await POST(
      new Request("https://example.com/api/stripe/webhook", { method: "POST", body: "{}" }),
    );
    expect(res.status).toBe(400);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
  });

  it("rejects a bad signature", async () => {
    constructEventAsync.mockRejectedValue(new Error("bad signature"));
    const res = await POST(request());
    expect(res.status).toBe(400);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
  });

  it("returns 5xx when the signing secret isn't configured, so Stripe retries", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const res = await POST(request());
    // A missing secret is our misconfiguration, not a malformed request — a
    // 4xx would tell Stripe to give up on an event we could still handle
    // after a fixed deploy.
    expect(res.status).toBe(500);
  });
});

describe("idempotency", () => {
  it("processes a first delivery and marks it completed", async () => {
    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(syncSubscriptionById).toHaveBeenCalledWith("sub_1");
    expect(prisma.stripeWebhookEvent.update).toHaveBeenCalledWith({
      where: { id: "evt_1" },
      data: { completedAt: expect.any(Date) },
    });
  });

  it("short-circuits a duplicate delivery of an already-completed event", async () => {
    prisma.stripeWebhookEvent.create.mockRejectedValue(new KnownRequestError("P2002"));
    prisma.stripeWebhookEvent.findUnique.mockResolvedValue({
      id: "evt_1",
      completedAt: new Date(),
      attempts: 1,
    });

    const res = await POST(request());

    expect(await res.json()).toMatchObject({ duplicate: true });
    expect(syncSubscriptionById).not.toHaveBeenCalled();
  });

  /**
   * The regression this exists for: the handler used to write the event row
   * *before* doing the work and swallow every failure with a 200. Any
   * transient error was therefore permanent — a dropped
   * `customer.subscription.deleted` left a cancelled customer with paid
   * access forever, and Stripe was told everything was fine.
   */
  it("retries a claimed-but-incomplete event instead of treating it as done", async () => {
    prisma.stripeWebhookEvent.create.mockRejectedValue(new KnownRequestError("P2002"));
    prisma.stripeWebhookEvent.findUnique.mockResolvedValue({
      id: "evt_1",
      completedAt: null,
      attempts: 1,
    });

    const res = await POST(request());

    expect(res.status).toBe(200);
    // The work is redone, and the attempt counter advances.
    expect(syncSubscriptionById).toHaveBeenCalledWith("sub_1");
    expect(prisma.stripeWebhookEvent.update).toHaveBeenCalledWith({
      where: { id: "evt_1" },
      data: { attempts: 2 },
    });
  });
});

describe("failure handling", () => {
  it("returns 5xx and leaves the event incomplete when the sync throws", async () => {
    syncSubscriptionById.mockRejectedValue(new Error("Stripe unavailable"));

    const res = await POST(request());

    expect(res.status).toBe(500);
    // Crucially, it must NOT be stamped completed — that's what makes the
    // redelivery reprocess it.
    expect(prisma.stripeWebhookEvent.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ completedAt: expect.any(Date) }) }),
    );
  });

  it("completes terminal outcomes rather than asking for a redelivery", async () => {
    for (const outcome of ["unattributable", "superseded"] as const) {
      vi.clearAllMocks();
      prisma.stripeWebhookEvent.create.mockResolvedValue({});
      prisma.stripeWebhookEvent.update.mockResolvedValue({});
      syncSubscriptionById.mockResolvedValue(outcome);

      const res = await POST(request());

      expect(res.status, outcome).toBe(200);
      expect(prisma.stripeWebhookEvent.update, outcome).toHaveBeenCalledWith({
        where: { id: "evt_1" },
        data: { completedAt: expect.any(Date) },
      });
    }
  });

  it("returns 5xx and leaves the event incomplete when the catalog sync throws", async () => {
    constructEventAsync.mockResolvedValue(event({ type: "price.updated", data: { object: {} } }));
    handleCatalogEvent.mockRejectedValue(new Error("Stripe unavailable"));

    const res = await POST(request());

    expect(res.status).toBe(500);
    expect(prisma.stripeWebhookEvent.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ completedAt: expect.any(Date) }) }),
    );
  });
});

describe("event coverage", () => {
  it("ignores an event type it doesn't handle, but still records it", async () => {
    constructEventAsync.mockResolvedValue(event({ type: "customer.created" }));

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
    expect(handleCheckoutSessionCompleted).not.toHaveBeenCalled();
    expect(handleSubscriptionUpdated).not.toHaveBeenCalled();
    expect(prisma.stripeWebhookEvent.update).toHaveBeenCalledWith({
      where: { id: "evt_1" },
      data: { completedAt: expect.any(Date) },
    });
  });

  /**
   * `customer.subscription.updated` has its own credits-aware handler (the
   * diff-driven "workhorse" in sync.ts — tier switches, renewals,
   * reactivation all funnel through it) and must NOT go through the plain
   * `syncSubscriptionById`, which has no credits side effect.
   */
  it("routes customer.subscription.updated through handleSubscriptionUpdated, not the plain sync", async () => {
    constructEventAsync.mockResolvedValue(
      event({ type: "customer.subscription.updated", data: { object: { id: "sub_1" } } }),
    );

    await POST(request());

    expect(handleSubscriptionUpdated).toHaveBeenCalledWith("sub_1");
    expect(syncSubscriptionById).not.toHaveBeenCalled();
  });

  /**
   * checkout.session.completed's payload *is* the Checkout Session — the
   * handler must be called with that object directly (it grants the tier's
   * initial credits), not with a bare subscription id via the plain sync.
   */
  it("routes checkout.session.completed through handleCheckoutSessionCompleted with the session payload", async () => {
    const session = { id: "cs_1", subscription: "sub_from_checkout", metadata: { profileId: "prof_1" } };
    constructEventAsync.mockResolvedValue(
      event({ type: "checkout.session.completed", data: { object: session } }),
    );

    await POST(request());

    expect(handleCheckoutSessionCompleted).toHaveBeenCalledWith(session);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
  });

  it.each([
    "customer.subscription.deleted",
    "customer.subscription.paused",
    "customer.subscription.resumed",
    "customer.subscription.trial_will_end",
  ])("syncs %s through the plain, no-credits-side-effect sync", async (type) => {
    constructEventAsync.mockResolvedValue(event({ type, data: { object: { id: "sub_1" } } }));

    await POST(request());

    expect(syncSubscriptionById).toHaveBeenCalledWith("sub_1");
    expect(syncNewSubscriptionByIdWithInitialGrant).not.toHaveBeenCalled();
    expect(handleSubscriptionUpdated).not.toHaveBeenCalled();
    expect(handleCheckoutSessionCompleted).not.toHaveBeenCalled();
  });

  /**
   * `customer.subscription.created` is the one subscription event with a
   * grant-aware handler in that bucket — it's the defensive reconciliation
   * for `free-tier.ts`'s synchronous signup enrollment (see
   * packages/billing/CLAUDE.md), so it must go through
   * `syncNewSubscriptionByIdWithInitialGrant` (which grants the tier's initial
   * credits, idempotently), NOT the plain `syncSubscriptionById`.
   */
  it("routes customer.subscription.created through the grant-aware sync, not the plain one", async () => {
    constructEventAsync.mockResolvedValue(
      event({ type: "customer.subscription.created", data: { object: { id: "sub_1" } } }),
    );

    await POST(request());

    expect(syncNewSubscriptionByIdWithInitialGrant).toHaveBeenCalledWith("sub_1", "stripe:evt_1");
    expect(syncSubscriptionById).not.toHaveBeenCalled();
    expect(handleSubscriptionUpdated).not.toHaveBeenCalled();
    expect(handleCheckoutSessionCompleted).not.toHaveBeenCalled();
  });

  it.each(["invoice.paid", "invoice.payment_failed", "invoice.payment_action_required"])(
    "reads the subscription off the invoice parent on %s",
    async (type) => {
      constructEventAsync.mockResolvedValue(
        event({
          type,
          data: {
            object: { parent: { subscription_details: { subscription: "sub_from_invoice" } } },
          },
        }),
      );

      await POST(request());

      expect(syncSubscriptionById).toHaveBeenCalledWith("sub_from_invoice");
    },
  );

  it("completes an invoice event that carries no subscription", async () => {
    constructEventAsync.mockResolvedValue(
      event({ type: "invoice.paid", data: { object: { parent: null } } }),
    );

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
    expect(prisma.stripeWebhookEvent.update).toHaveBeenCalledWith({
      where: { id: "evt_1" },
      data: { completedAt: expect.any(Date) },
    });
  });

  it("completes a subscription-sync event with no extractable subscription id, without retrying", async () => {
    constructEventAsync.mockResolvedValue(
      event({ type: "checkout.session.completed", data: { object: { subscription: null } } }),
    );

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(handleCheckoutSessionCompleted).not.toHaveBeenCalled();
    expect(prisma.stripeWebhookEvent.update).toHaveBeenCalledWith({
      where: { id: "evt_1" },
      data: { completedAt: expect.any(Date) },
    });
  });

  it("logs but still completes an unattributable subscription outcome", async () => {
    // `customer.subscription.created` routes through the grant-aware sync, so
    // the terminal outcome comes from there.
    syncNewSubscriptionByIdWithInitialGrant.mockResolvedValue("unattributable");
    constructEventAsync.mockResolvedValue(
      event({ type: "customer.subscription.created", data: { object: { id: "sub_1" } } }),
    );

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(prisma.stripeWebhookEvent.update).toHaveBeenCalledWith({
      where: { id: "evt_1" },
      data: { completedAt: expect.any(Date) },
    });
  });

  /**
   * Catalog events (price.* / product.*) are a completely separate dispatch
   * path from subscription-sync events — a price update must never touch
   * syncSubscriptionById/handleSubscriptionUpdated, and vice versa.
   */
  it("dispatches a catalog event through handleCatalogEvent only", async () => {
    const priceEvent = event({ type: "price.updated", data: { object: { id: "price_1" } } });
    constructEventAsync.mockResolvedValue(priceEvent);

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(handleCatalogEvent).toHaveBeenCalledWith(priceEvent);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
    expect(handleSubscriptionUpdated).not.toHaveBeenCalled();
    expect(handleCheckoutSessionCompleted).not.toHaveBeenCalled();
  });

  it.each(["price.created", "price.deleted", "product.created", "product.updated", "product.deleted"])(
    "dispatches %s through handleCatalogEvent",
    async (type) => {
      constructEventAsync.mockResolvedValue(event({ type, data: { object: {} } }));

      await POST(request());

      expect(handleCatalogEvent).toHaveBeenCalled();
    },
  );
});
