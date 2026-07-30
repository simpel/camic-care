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
const ensureBillingAccountFromCheckoutSession = vi.fn();
const constructEventAsync = vi.fn();

vi.mock("@repo/db", () => ({
  prisma,
  Prisma: { PrismaClientKnownRequestError: KnownRequestError },
}));
vi.mock("@repo/billing", () => ({
  syncSubscriptionById,
  ensureBillingAccountFromCheckoutSession,
  getStripe: () => ({ webhooks: { constructEventAsync } }),
}));

const { POST } = await import("../../../../../app/api/stripe/webhook/route");

function request(body = "{}") {
  return new Request("https://example.com/api/stripe/webhook", {
    method: "POST",
    body,
    headers: { "stripe-signature": "sig_test" },
  });
}

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_1",
    type: "customer.subscription.updated",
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
  ensureBillingAccountFromCheckoutSession.mockResolvedValue(undefined);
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
});

describe("event coverage", () => {
  it("ignores an event type it doesn't handle, but still records it", async () => {
    constructEventAsync.mockResolvedValue(event({ type: "customer.created" }));

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(syncSubscriptionById).not.toHaveBeenCalled();
  });

  it.each([
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "customer.subscription.paused",
    "customer.subscription.resumed",
    "customer.subscription.trial_will_end",
  ])("syncs on %s", async (type) => {
    constructEventAsync.mockResolvedValue(event({ type }));

    await POST(request());

    expect(syncSubscriptionById).toHaveBeenCalledWith("sub_1");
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

  it("resolves the subscription from a completed checkout session", async () => {
    const session = { subscription: "sub_from_checkout" };
    constructEventAsync.mockResolvedValue(
      event({ type: "checkout.session.completed", data: { object: session } }),
    );

    await POST(request());

    expect(syncSubscriptionById).toHaveBeenCalledWith("sub_from_checkout");
  });

  /**
   * A Payment Link checkout is the backend's first contact with this
   * customer — there's no prior backend-created Checkout Session to have
   * already created the BillingAccount row, so the webhook has to.
   */
  it("ensures the BillingAccount exists before syncing on checkout.session.completed", async () => {
    const session = { subscription: "sub_from_checkout", client_reference_id: "prof_1" };
    constructEventAsync.mockResolvedValue(
      event({ type: "checkout.session.completed", data: { object: session } }),
    );

    await POST(request());

    expect(ensureBillingAccountFromCheckoutSession).toHaveBeenCalledWith(session);
  });
});
