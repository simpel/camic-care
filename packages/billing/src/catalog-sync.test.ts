import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

const prisma = {
  priceTier: { upsert: vi.fn(), updateMany: vi.fn() },
};
const productsRetrieve = vi.fn();
const pricesList = vi.fn();

vi.mock("@repo/db", () => ({ prisma }));
vi.mock("./stripe", () => ({
  getStripe: () => ({
    products: { retrieve: productsRetrieve },
    prices: { list: pricesList },
  }),
}));

const {
  handleCatalogEvent,
  syncPriceTierFromPrice,
  syncProductPrices,
  deactivatePriceTier,
  deactivateProductPriceTiers,
} = await import("./catalog-sync");

/** A tagged app-tier product. */
function taggedProduct(overrides: Record<string, unknown> = {}): Stripe.Product {
  return {
    id: "prod_1",
    object: "product",
    name: "200 credits",
    description: "200 AI credits per month",
    active: true,
    metadata: { app_tier: "true" },
    ...overrides,
  } as unknown as Stripe.Product;
}

/** A Price on a tagged product, with valid credits metadata, and the product
 * already expanded (as the webhook payload and bootstrap script both do). */
function taggedPrice(overrides: Record<string, unknown> = {}): Stripe.Price {
  return {
    id: "price_200",
    object: "price",
    active: true,
    currency: "usd",
    unit_amount: 390,
    metadata: { credits: "200" },
    product: taggedProduct(),
    ...overrides,
  } as unknown as Stripe.Price;
}

function event(type: Stripe.Event["type"], object: unknown): Stripe.Event {
  return { id: "evt_1", type, data: { object } } as unknown as Stripe.Event;
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.priceTier.upsert.mockResolvedValue({});
  prisma.priceTier.updateMany.mockResolvedValue({ count: 1 });
});

describe("syncPriceTierFromPrice", () => {
  it("upserts a PriceTier for a price on a tagged product with valid credits metadata", async () => {
    await syncPriceTierFromPrice(taggedPrice());

    expect(prisma.priceTier.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { stripePriceId: "price_200" },
        create: expect.objectContaining({
          stripePriceId: "price_200",
          stripeProductId: "prod_1",
          name: "200 credits",
          unitAmountCents: 390,
          currency: "usd",
          credits: 200,
          active: true,
        }),
      }),
    );
  });

  /**
   * The regression this guards against: every tier here shares one Stripe
   * Product ("Credits Subscription"), so `product.description` is the same
   * (usually empty) string for every tier and can't distinguish them — the
   * per-tier text merchants actually set is the Price's `nickname`.
   */
  it("takes description from the price's nickname, not the shared product description", async () => {
    await syncPriceTierFromPrice(
      taggedPrice({ nickname: "200 Credits / month", product: taggedProduct({ description: null }) }),
    );

    expect(prisma.priceTier.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ description: "200 Credits / month" }),
      }),
    );
  });

  it("falls back to the product description when the price has no nickname", async () => {
    await syncPriceTierFromPrice(
      taggedPrice({ nickname: null, product: taggedProduct({ description: "200 AI credits per month" }) }),
    );

    expect(prisma.priceTier.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ description: "200 AI credits per month" }),
      }),
    );
  });

  /**
   * The regression this guards against: syncing every Stripe product on the
   * account (e.g. an unrelated one-off invoice item) into the tier catalog,
   * rather than only the ones this app actually sells as a subscription tier.
   */
  it("ignores a price on an untagged product — no write, no error", async () => {
    await syncPriceTierFromPrice(
      taggedPrice({ product: taggedProduct({ id: "prod_other", metadata: {} }) }),
    );

    expect(prisma.priceTier.upsert).not.toHaveBeenCalled();
    expect(prisma.priceTier.updateMany).not.toHaveBeenCalled();
  });

  /**
   * The regression this guards against: a price missing (or with garbage)
   * `credits` metadata must never upsert — that would either create a
   * PriceTier with a nonsense credit grant, or clobber a good row already on
   * file with one. "Log and leave alone."
   */
  it("skips a price with no credits metadata, without upserting", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await syncPriceTierFromPrice(taggedPrice({ metadata: {} }));

    expect(prisma.priceTier.upsert).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("credits"));
    warn.mockRestore();
  });

  it("skips a price with non-numeric credits metadata rather than upserting garbage", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await syncPriceTierFromPrice(taggedPrice({ metadata: { credits: "not-a-number" } }));

    expect(prisma.priceTier.upsert).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("fetches the product when the price only carries a product id string", async () => {
    productsRetrieve.mockResolvedValue(taggedProduct());

    await syncPriceTierFromPrice(taggedPrice({ product: "prod_1" }));

    expect(productsRetrieve).toHaveBeenCalledWith("prod_1");
    expect(prisma.priceTier.upsert).toHaveBeenCalled();
  });

  it("deactivates the tier when the price itself is inactive", async () => {
    await syncPriceTierFromPrice(taggedPrice({ active: false }));

    expect(prisma.priceTier.updateMany).toHaveBeenCalledWith({
      where: { stripePriceId: "price_200" },
      data: expect.objectContaining({ active: false }),
    });
    expect(prisma.priceTier.upsert).not.toHaveBeenCalled();
  });
});

describe("deactivatePriceTier / deactivateProductPriceTiers", () => {
  it("never hard-deletes — price.deleted only flips active to false", async () => {
    await deactivatePriceTier("price_200");

    expect(prisma.priceTier.updateMany).toHaveBeenCalledWith({
      where: { stripePriceId: "price_200" },
      data: expect.objectContaining({ active: false }),
    });
  });

  it("deactivates every tier under a product on product.deleted", async () => {
    await deactivateProductPriceTiers("prod_1");

    expect(prisma.priceTier.updateMany).toHaveBeenCalledWith({
      where: { stripeProductId: "prod_1" },
      data: expect.objectContaining({ active: false }),
    });
  });
});

describe("syncProductPrices", () => {
  it("lists and upserts every price on a tagged product", async () => {
    pricesList.mockResolvedValue({
      data: [
        { id: "price_100", active: true, currency: "usd", unit_amount: 199, metadata: { credits: "100" } },
        { id: "price_200", active: true, currency: "usd", unit_amount: 390, metadata: { credits: "200" } },
      ],
    });

    await syncProductPrices(taggedProduct());

    expect(pricesList).toHaveBeenCalledWith({ product: "prod_1", limit: 100 });
    expect(prisma.priceTier.upsert).toHaveBeenCalledTimes(2);
  });

  it("does nothing for an untagged product — no Stripe list call even", async () => {
    await syncProductPrices(taggedProduct({ metadata: {} }));

    expect(pricesList).not.toHaveBeenCalled();
    expect(prisma.priceTier.upsert).not.toHaveBeenCalled();
  });
});

describe("handleCatalogEvent", () => {
  it("upserts on price.created", async () => {
    await handleCatalogEvent(event("price.created", taggedPrice()));
    expect(prisma.priceTier.upsert).toHaveBeenCalled();
  });

  it("upserts on price.updated", async () => {
    await handleCatalogEvent(event("price.updated", taggedPrice()));
    expect(prisma.priceTier.upsert).toHaveBeenCalled();
  });

  it("deactivates on price.deleted", async () => {
    await handleCatalogEvent(event("price.deleted", { id: "price_200" }));

    expect(prisma.priceTier.updateMany).toHaveBeenCalledWith({
      where: { stripePriceId: "price_200" },
      data: expect.objectContaining({ active: false }),
    });
    expect(prisma.priceTier.upsert).not.toHaveBeenCalled();
  });

  it("re-syncs a product's prices on product.updated", async () => {
    pricesList.mockResolvedValue({ data: [taggedPrice()] });

    await handleCatalogEvent(event("product.updated", taggedProduct()));

    expect(pricesList).toHaveBeenCalledWith({ product: "prod_1", limit: 100 });
  });

  it("deactivates every tier on product.deleted", async () => {
    await handleCatalogEvent(event("product.deleted", taggedProduct()));

    expect(prisma.priceTier.updateMany).toHaveBeenCalledWith({
      where: { stripeProductId: "prod_1" },
      data: expect.objectContaining({ active: false }),
    });
  });

  it("deactivates every tier when a product.updated event reports active: false", async () => {
    await handleCatalogEvent(event("product.updated", taggedProduct({ active: false })));

    expect(prisma.priceTier.updateMany).toHaveBeenCalledWith({
      where: { stripeProductId: "prod_1" },
      data: expect.objectContaining({ active: false }),
    });
    expect(pricesList).not.toHaveBeenCalled();
  });

  it("ignores an untagged product on product.created", async () => {
    await handleCatalogEvent(event("product.created", taggedProduct({ metadata: {} })));

    expect(pricesList).not.toHaveBeenCalled();
    expect(prisma.priceTier.updateMany).not.toHaveBeenCalled();
  });
});
