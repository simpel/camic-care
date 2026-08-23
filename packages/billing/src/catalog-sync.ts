import type Stripe from "stripe";
import { prisma } from "@repo/db";
import { getStripe } from "./stripe";

/**
 * Webhook-driven Stripe price/tier catalog sync.
 *
 * Stripe is the source of truth for tier definitions (price, name,
 * description, credits) — this module keeps the local `PriceTier` mirror
 * current in response to `price.*`/`product.*` webhook events. A Price
 * created (or tagged `app_tier`/given `credits` metadata) before the webhook
 * endpoint was registered never reaches `PriceTier` this way (webhooks
 * aren't retroactive) — `syncAllPriceTiers` below and
 * `scripts/bootstrap-price-tier.ts` are the two recovery paths for that.
 */

/** Only Products carrying this metadata tag are synced — everything else
 * (other Stripe products on the same account) is ignored entirely. */
const APP_TIER_METADATA_KEY = "app_tier";
const APP_TIER_METADATA_VALUE = "true";

/** The `CreditPack` analogue of `APP_TIER_METADATA_KEY` — a deliberately
 * distinct tag (not a `kind` value on the same key) so a Product can never
 * satisfy both at once by a typo; `handleCatalogEvent` below treats a
 * double-tagged Product as an error, not an ambiguity to resolve silently. */
const APP_CREDIT_PACK_METADATA_KEY = "app_credit_pack";
const APP_CREDIT_PACK_METADATA_VALUE = "true";

/** Per-tier credit grant, read from the Price's own metadata (not the
 * Product's) so different prices on the same tagged product can carry
 * different credit amounts. Reused as-is for credit packs — same key, same
 * per-Price scoping. */
const CREDITS_METADATA_KEY = "credits";

export const CATALOG_SYNC_EVENTS = new Set<Stripe.Event["type"]>([
  "price.created",
  "price.updated",
  "price.deleted",
  "product.created",
  "product.updated",
  "product.deleted",
]);

function isAppTierProduct(product: Pick<Stripe.Product, "metadata">): boolean {
  return product.metadata?.[APP_TIER_METADATA_KEY] === APP_TIER_METADATA_VALUE;
}

function isCreditPackProduct(product: Pick<Stripe.Product, "metadata">): boolean {
  return product.metadata?.[APP_CREDIT_PACK_METADATA_KEY] === APP_CREDIT_PACK_METADATA_VALUE;
}

function isDeletedProduct(
  product: Stripe.Product | Stripe.DeletedProduct,
): product is Stripe.DeletedProduct {
  return (product as Stripe.DeletedProduct).deleted === true;
}

/** `credits` is required and must be a positive integer — anything else is
 * treated the same as "missing" so a typo'd metadata value can't silently
 * grant the wrong amount. */
function parseCredits(price: Pick<Stripe.Price, "metadata">): number | null {
  const raw = price.metadata?.[CREDITS_METADATA_KEY];
  if (!raw) return null;
  const credits = Number(raw);
  return Number.isInteger(credits) && credits > 0 ? credits : null;
}

async function resolveProduct(
  price: Stripe.Price,
): Promise<Stripe.Product | Stripe.DeletedProduct> {
  if (typeof price.product === "string") {
    return getStripe().products.retrieve(price.product);
  }
  return price.product;
}

/** Soft-deactivate a single tier by Price id. Never a hard delete — an
 * existing `Subscription` referencing this tier must keep working; only new
 * Checkout Sessions filter on `active: true`. A no-op (not an error) if no
 * row exists yet, since a `price.deleted` can arrive for a Price we never
 * synced (e.g. it was never tagged `app_tier`). */
export async function deactivatePriceTier(stripePriceId: string): Promise<void> {
  await prisma.priceTier.updateMany({
    where: { stripePriceId },
    data: { active: false, lastSyncedAt: new Date() },
  });
}

/** Soft-deactivate every tier tied to a Product (product.deleted, or a
 * product-level `active: false`). */
export async function deactivateProductPriceTiers(stripeProductId: string): Promise<void> {
  await prisma.priceTier.updateMany({
    where: { stripeProductId },
    data: { active: false, lastSyncedAt: new Date() },
  });
}

/**
 * Upsert (or deactivate) the `PriceTier` row for a single Price.
 *
 * Shared by the `price.created`/`price.updated` handlers and
 * `syncProductPrices` (the product.* re-sync path), so both go through
 * exactly the same filter/skip/upsert logic.
 */
export async function syncPriceTierFromPrice(price: Stripe.Price): Promise<void> {
  const product = await resolveProduct(price);

  if (isDeletedProduct(product)) {
    await deactivatePriceTier(price.id);
    return;
  }

  if (!isAppTierProduct(product)) {
    // Untagged product: ignore entirely — no PriceTier write, no error.
    return;
  }

  if (price.type !== "recurring") {
    // A second, independent guard beyond the metadata tag: a Checkout
    // Session in mode:"subscription" can only ever use a recurring Price, so
    // this can only fire on a mistagged Product (e.g. app_tier put on a
    // one-time Price meant for CreditPack) — never a state a correctly
    // configured catalog can reach.
    console.warn(
      `[billing] price ${price.id} on app_tier product ${product.id} is not a recurring price — skipping catalog sync`,
    );
    return;
  }

  if (!price.active) {
    await deactivatePriceTier(price.id);
    return;
  }

  if (typeof price.unit_amount !== "number") {
    console.warn(
      `[billing] price ${price.id} on tagged product ${product.id} has no fixed unit_amount — skipping catalog sync`,
    );
    return;
  }

  // "Log and leave alone": missing/invalid credits metadata must never
  // upsert (which would either create a garbage row or clobber a good one
  // already on file) — just warn and stop.
  const credits = parseCredits(price);
  if (credits === null) {
    console.warn(
      `[billing] price ${price.id} on tagged product ${product.id} is missing valid "credits" metadata — skipping catalog sync`,
    );
    return;
  }

  const fields = {
    stripeProductId: product.id,
    name: product.name,
    // The Product's own `description` is shared across every Price on it
    // (all tiers here are one "Credits Subscription" product), so it can
    // never distinguish tiers — the per-tier text merchants actually set is
    // the Price's `nickname` ("20 Credits / month" etc.). Fall back to the
    // product description for a product modeled with one Price each.
    description: price.nickname ?? product.description ?? null,
    unitAmountCents: price.unit_amount,
    currency: price.currency,
    credits,
    active: true,
    lastSyncedAt: new Date(),
  };

  await prisma.priceTier.upsert({
    where: { stripePriceId: price.id },
    create: { stripePriceId: price.id, ...fields },
    update: fields,
  });
}

/**
 * `product.created`/`product.updated`: re-sync every Price on this Product,
 * since the event itself carries no Price payload. Prices aren't hard
 * deleted in Stripe, so listing (rather than diffing) is safe — an
 * archived/deactivated Price still shows up here with `active: false` and
 * gets deactivated by `syncPriceTierFromPrice`, same as a direct
 * `price.updated` would.
 */
export async function syncProductPrices(product: Stripe.Product): Promise<void> {
  if (!isAppTierProduct(product)) return;

  const stripe = getStripe();
  const prices = await stripe.prices.list({ product: product.id, limit: 100 });
  for (const price of prices.data) {
    // Attach the already-fetched product so syncPriceTierFromPrice doesn't
    // re-fetch it via the API for every price on the product.
    await syncPriceTierFromPrice({ ...price, product });
  }
}

// ---------------------------------------------------------------------------
// CreditPack sync — the `PriceTier` functions above, mirrored for one-time
// top-up Prices tagged `app_credit_pack` instead of `app_tier`. See the
// module doc comment and `CreditPack`'s schema doc comment for why this is a
// parallel table/sync rather than a `kind` column reusing the PriceTier path.
// ---------------------------------------------------------------------------

/** Soft-deactivate a single pack by Price id — same "never a hard delete"
 * reasoning as `deactivatePriceTier`: a past `CreditPackPurchase` must keep
 * meaning what it meant, and only new Checkout Sessions filter on
 * `active: true`. */
export async function deactivateCreditPack(stripePriceId: string): Promise<void> {
  await prisma.creditPack.updateMany({
    where: { stripePriceId },
    data: { active: false, lastSyncedAt: new Date() },
  });
}

/** Soft-deactivate every pack tied to a Product. */
export async function deactivateProductCreditPacks(stripeProductId: string): Promise<void> {
  await prisma.creditPack.updateMany({
    where: { stripeProductId },
    data: { active: false, lastSyncedAt: new Date() },
  });
}

/**
 * Upsert (or deactivate) the `CreditPack` row for a single Price. Mirrors
 * `syncPriceTierFromPrice` exactly, gated on `isCreditPackProduct` instead of
 * `isAppTierProduct` and `price.type === "one_time"` instead of
 * `"recurring"`.
 */
export async function syncCreditPackFromPrice(price: Stripe.Price): Promise<void> {
  const product = await resolveProduct(price);

  if (isDeletedProduct(product)) {
    await deactivateCreditPack(price.id);
    return;
  }

  if (!isCreditPackProduct(product)) {
    // Untagged product: ignore entirely — no CreditPack write, no error.
    return;
  }

  if (price.type !== "one_time") {
    // Second independent guard beyond the metadata tag — a mode:"payment"
    // Checkout Session can only use a one-time Price, so this can only fire
    // on a mistagged Product.
    console.warn(
      `[billing] price ${price.id} on app_credit_pack product ${product.id} is not a one-time price — skipping catalog sync`,
    );
    return;
  }

  if (!price.active) {
    await deactivateCreditPack(price.id);
    return;
  }

  if (typeof price.unit_amount !== "number") {
    console.warn(
      `[billing] price ${price.id} on tagged product ${product.id} has no fixed unit_amount — skipping catalog sync`,
    );
    return;
  }

  const credits = parseCredits(price);
  if (credits === null) {
    console.warn(
      `[billing] price ${price.id} on tagged product ${product.id} is missing valid "credits" metadata — skipping catalog sync`,
    );
    return;
  }

  const fields = {
    stripeProductId: product.id,
    name: product.name,
    description: price.nickname ?? product.description ?? null,
    unitAmountCents: price.unit_amount,
    currency: price.currency,
    credits,
    active: true,
    lastSyncedAt: new Date(),
  };

  await prisma.creditPack.upsert({
    where: { stripePriceId: price.id },
    create: { stripePriceId: price.id, ...fields },
    update: fields,
  });
}

/** `product.created`/`product.updated` re-sync for credit packs — mirrors
 * `syncProductPrices`. */
export async function syncProductCreditPacks(product: Stripe.Product): Promise<void> {
  if (!isCreditPackProduct(product)) return;

  const stripe = getStripe();
  const prices = await stripe.prices.list({ product: product.id, limit: 100 });
  for (const price of prices.data) {
    await syncCreditPackFromPrice({ ...price, product });
  }
}

/**
 * Current flat monthly subscription price, in USD cents — the lowest-priced
 * active paid (`unitAmountCents > 0`) `PriceTier`. Webhook-synced, not a
 * build-time literal: a price change in the Stripe Dashboard reaches this
 * the moment the `price.updated` webhook lands, no deploy needed. Throws if
 * the catalog has no active paid tier yet (see the module doc comment —
 * webhooks aren't retroactive, so this means the Price hasn't synced).
 */
export async function getBasePriceUsdCents(): Promise<number> {
  const tier = await prisma.priceTier.findFirst({
    where: { active: true, unitAmountCents: { gt: 0 } },
    orderBy: { unitAmountCents: "asc" },
  });
  if (!tier) {
    throw new Error(
      "[billing] getBasePriceUsdCents: no active paid PriceTier found — has the price.* catalog sync run for it yet?",
    );
  }
  return tier.unitAmountCents;
}

/**
 * Same lookup as `getBasePriceUsdCents`, but for a caller whose primary job
 * isn't billing — an admin page that shows margin as one detail among many
 * shouldn't 500 in full just because a Preview/sandbox Stripe mode hasn't
 * had its price catalog set up yet (see
 * docs/plans/credits-billing-stripe-setup.md). Logs and returns `null`
 * instead of throwing.
 */
export async function getBasePriceUsdCentsOrNull(): Promise<number | null> {
  try {
    return await getBasePriceUsdCents();
  } catch (error) {
    console.error("[billing] getBasePriceUsdCentsOrNull:", error);
    return null;
  }
}

export type CatalogSyncSummary = {
  productsScanned: number;
  activeTiers: number;
};

/**
 * Full resync: lists every Product in the Stripe account and re-syncs every
 * Price on each `app_tier`-tagged one, upserting/deactivating `PriceTier`
 * rows to match. Reuses `syncProductPrices` — the exact function the
 * `product.*` webhook handler calls — so this is not a parallel write path;
 * it just drives it across the whole catalog instead of one product. For
 * recovering a `PriceTier` table that's empty or stale (a database reset, or
 * prices that changed while the webhook endpoint was down), not the
 * steady-state path, which stays webhook-driven. Exposed via the "Resync
 * catalog" button on `/admin/billing`.
 */
export async function syncAllPriceTiers(): Promise<CatalogSyncSummary> {
  const stripe = getStripe();
  let productsScanned = 0;
  for await (const product of stripe.products.list({ limit: 100 })) {
    productsScanned++;
    await syncProductPrices(product);
  }
  const activeTiers = await prisma.priceTier.count({ where: { active: true } });
  return { productsScanned, activeTiers };
}

export type CreditPackSyncSummary = {
  productsScanned: number;
  activePacks: number;
};

/** `syncAllPriceTiers`'s sibling for credit packs — same "webhooks aren't
 * retroactive" recovery reasoning, driven by the same `syncProductCreditPacks`
 * the `product.*` webhook handler calls. Exposed via the "Resync catalog"
 * admin action alongside `syncAllPriceTiers`. */
export async function syncAllCreditPacks(): Promise<CreditPackSyncSummary> {
  const stripe = getStripe();
  let productsScanned = 0;
  for await (const product of stripe.products.list({ limit: 100 })) {
    productsScanned++;
    await syncProductCreditPacks(product);
  }
  const activePacks = await prisma.creditPack.count({ where: { active: true } });
  return { productsScanned, activePacks };
}

/**
 * Whether a Product is tagged as both an `app_tier` (subscription tier) and
 * an `app_credit_pack` (one-off top-up) — a configuration error in the
 * Stripe Dashboard (the two tags are meant to be mutually exclusive), not an
 * ambiguity either sync path should try to resolve on its own. Checked once,
 * before dispatching to either `syncPriceTierFromPrice`/`syncCreditPackFromPrice`
 * or `syncProductPrices`/`syncProductCreditPacks`, so a double-tagged Product
 * never partially syncs into one table before being caught.
 */
function isDoubleTaggedProduct(product: Pick<Stripe.Product, "metadata">): boolean {
  return isAppTierProduct(product) && isCreditPackProduct(product);
}

/** Webhook route entry point — dispatches one `price.*`/`product.*` event.
 * `PriceTier` and `CreditPack` sync ride the same event set (both are driven
 * off Stripe's generic `price.*`/`product.*` catalog events, tagged apart at
 * the Product-metadata level, not by event type) — each sync function
 * independently no-ops on a Product it isn't tagged for, so calling both
 * unconditionally can't cross-write, short of the double-tagged case guarded
 * against below. */
export async function handleCatalogEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "price.created":
    case "price.updated": {
      const price = event.data.object as Stripe.Price;
      const product = await resolveProduct(price);
      if (!isDeletedProduct(product) && isDoubleTaggedProduct(product)) {
        console.error(
          `[billing] product ${product.id} tagged both app_tier and app_credit_pack — skipping catalog sync for price ${price.id}`,
        );
        return;
      }
      // Attach the already-fetched product so neither sync function
      // re-fetches it via the API.
      const priceWithProduct = { ...price, product };
      await syncPriceTierFromPrice(priceWithProduct);
      await syncCreditPackFromPrice(priceWithProduct);
      return;
    }
    case "price.deleted": {
      const price = event.data.object as Stripe.Price;
      await deactivatePriceTier(price.id);
      await deactivateCreditPack(price.id);
      return;
    }
    case "product.created":
    case "product.updated": {
      const product = event.data.object as Stripe.Product;
      if (product.active === false) {
        await deactivateProductPriceTiers(product.id);
        await deactivateProductCreditPacks(product.id);
        return;
      }
      if (isDoubleTaggedProduct(product)) {
        console.error(
          `[billing] product ${product.id} tagged both app_tier and app_credit_pack — skipping catalog sync`,
        );
        return;
      }
      await syncProductPrices(product);
      await syncProductCreditPacks(product);
      return;
    }
    case "product.deleted": {
      const product = event.data.object as Stripe.Product;
      await deactivateProductPriceTiers(product.id);
      await deactivateProductCreditPacks(product.id);
      return;
    }
    default:
      return;
  }
}
