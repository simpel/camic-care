import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `/checkout/return` is the last thing a customer sees after paying, and for
 * a while it was the reason a broken top-up looked like a working one: every
 * non-success outcome — including a grant that threw — redirected to the
 * origin page with no param at all, which is byte-for-byte what a *success*
 * looks like minus one query string. The customer was charged, saw their
 * unchanged balance, and had nothing to tell them otherwise.
 *
 * These pin down which outcomes are allowed to stay silent. The rule is
 * "would a reasonable customer want to act on this?", not "is it non-success":
 * `not_ready` (webhook still landing) and `mismatch`/`superseded` (this
 * viewer isn't the session's owner / the event is about a replaced
 * subscription) are genuinely nothing to report; everything else is money
 * taken with nothing delivered.
 */

const reconcileCheckoutSession = vi.fn();
const reconcileTopUpCheckoutSession = vi.fn();
const getSession = vi.fn();

vi.mock("@repo/billing", () => ({ reconcileCheckoutSession, reconcileTopUpCheckoutSession }));
vi.mock("@repo/db/queries", () => ({ resolveProfileId: vi.fn(async () => "prof_1") }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: getSession } } }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

const { GET } = await import("@/app/checkout/return/route");

/** The redirect target as `pathname?search`, which is what these assert on. */
async function destinationOf(response: Response): Promise<string> {
  const location = response.headers.get("location");
  if (!location) throw new Error("expected a redirect with a Location header");
  const url = new URL(location);
  return `${url.pathname}${url.search}`;
}

function topUpReturn(query = "") {
  return new Request(
    `https://example.com/checkout/return?session_id=cs_1&kind=topup&returnPath=%2Faccount%2Fbilling&credits=100${query}`,
  );
}

function upgradeReturn() {
  return new Request(
    "https://example.com/checkout/return?session_id=cs_1&returnPath=%2Faccount%2Fbilling&credits=500",
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue({ user: { id: "user_1" } });
});

describe("top-up returns", () => {
  it("signals success with the credit count when the grant landed", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({ outcome: "granted", returnPath: "/account/billing" });

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing?topup=1&credits=100");
  });

  it("treats already_granted as success — the webhook simply got there first", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({
      outcome: "already_granted",
      returnPath: "/account/billing",
    });

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing?topup=1&credits=100");
  });

  it("says so when the buyer has no BillingAccount to credit", async () => {
    // The exact failure that shipped: paid at Stripe, nothing granted, and
    // previously a redirect indistinguishable from success.
    reconcileTopUpCheckoutSession.mockResolvedValue({
      outcome: "no_billing_account",
      returnPath: "/account/billing",
    });

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing?topup=failed");
  });

  it("says so when the session can't be attributed to anyone", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({
      outcome: "unattributable",
      returnPath: "/account/billing",
    });

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing?topup=failed");
  });

  it("stays silent while the payment is still settling", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({ outcome: "not_ready", returnPath: "/account/billing" });

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing");
  });

  it("stays silent on a mismatch — the webhook still credits the session's real owner", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({ outcome: "mismatch", returnPath: "/account/billing" });

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing");
  });

  it("reports a thrown reconcile rather than swallowing it into a silent redirect", async () => {
    reconcileTopUpCheckoutSession.mockRejectedValue(new Error("connection reset"));

    expect(await destinationOf(await GET(topUpReturn()))).toBe("/account/billing?topup=failed");
  });
});

describe("subscription returns", () => {
  it("signals success with the credit count when the sync landed", async () => {
    reconcileCheckoutSession.mockResolvedValue({ outcome: "synced", returnPath: "/account/billing" });

    expect(await destinationOf(await GET(upgradeReturn()))).toBe("/account/billing?upgraded=1&credits=500");
  });

  it("says so when a paid subscription can't be attributed to anyone", async () => {
    reconcileCheckoutSession.mockResolvedValue({ outcome: "unattributable", returnPath: "/account/billing" });

    expect(await destinationOf(await GET(upgradeReturn()))).toBe("/account/billing?upgraded=failed");
  });

  it("stays silent for not_ready and superseded, which need no customer action", async () => {
    reconcileCheckoutSession.mockResolvedValue({ outcome: "not_ready", returnPath: "/account/billing" });
    expect(await destinationOf(await GET(upgradeReturn()))).toBe("/account/billing");

    reconcileCheckoutSession.mockResolvedValue({ outcome: "superseded", returnPath: "/account/billing" });
    expect(await destinationOf(await GET(upgradeReturn()))).toBe("/account/billing");
  });

  it("reports a thrown reconcile rather than swallowing it into a silent redirect", async () => {
    reconcileCheckoutSession.mockRejectedValue(new Error("connection reset"));

    expect(await destinationOf(await GET(upgradeReturn()))).toBe("/account/billing?upgraded=failed");
  });
});

describe("return path safety", () => {
  it("ignores an off-site returnPath instead of redirecting the browser to it", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({ outcome: "granted", returnPath: "/account/billing" });

    const response = await GET(
      new Request(
        "https://example.com/checkout/return?session_id=cs_1&kind=topup&returnPath=https%3A%2F%2Fevil.example&credits=100",
      ),
    );

    expect(new URL(response.headers.get("location")!).origin).not.toBe("https://evil.example");
  });

  it("ignores a protocol-relative returnPath, which a browser would follow off-site", async () => {
    reconcileTopUpCheckoutSession.mockResolvedValue({ outcome: "granted", returnPath: "/account/billing" });

    const response = await GET(
      new Request(
        "https://example.com/checkout/return?session_id=cs_1&kind=topup&returnPath=%2F%2Fevil.example&credits=100",
      ),
    );

    expect(new URL(response.headers.get("location")!).host).not.toBe("evil.example");
  });

  it("sends an unauthenticated visitor to billing without reconciling anything", async () => {
    getSession.mockResolvedValue(null);

    const response = await GET(topUpReturn());

    expect(await destinationOf(response)).toBe("/account/billing");
    expect(reconcileTopUpCheckoutSession).not.toHaveBeenCalled();
  });
});
