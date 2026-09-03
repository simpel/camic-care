import { prisma } from "../index";
import type { OfferOutcome } from "../index";

/**
 * The delivered offer and what became of it.
 *
 * Everything about *why* an offer was made lives on its decision point; this
 * module only owns the delivery and its fate, so the two can never disagree
 * about which technique was offered.
 */

/** Attaches the embedding of the turn an offer answered.
 *
 * A separate statement because Prisma has no vector scalar, and deliberately
 * separable so the caller can defer it — the card must not wait on a write
 * nobody is looking at. The text itself is never stored in any form: see
 * docs/decisions/technique-offer-privacy.md, which is explicit that redacting a
 * sentence about someone's life does not make it stop being about their life.
 */
export async function attachOfferQueryEmbedding(
  offerId: string,
  embedding: number[],
): Promise<void> {
  const vector = `[${embedding.join(",")}]`;
  await prisma.$executeRawUnsafe(
    `UPDATE "intervention_offer" SET "queryEmbedding" = $1::vector WHERE "id" = $2`,
    vector,
    offerId,
  );
}

/** Attaches the embedding of the sentence the model wrote to introduce an
 * offer.
 *
 * Logged and not yet read — see `InterventionOffer.deliveryTextEmbedding`. What
 * was actually delivered sits between the action and the reward when the
 * delivery is generated rather than fixed, and capturing it now costs one
 * embedding on an offered turn where reconstructing it later would be
 * impossible. */
export async function attachOfferDeliveryEmbedding(
  offerId: string,
  embedding: number[],
): Promise<void> {
  const vector = `[${embedding.join(",")}]`;
  await prisma.$executeRawUnsafe(
    `UPDATE "intervention_offer" SET "deliveryTextEmbedding" = $1::vector WHERE "id" = $2`,
    vector,
    offerId,
  );
}

export type ResolveOfferInput = {
  offerId: string;
  outcome: Exclude<OfferOutcome, "pending">;
  /** The IDOR guard. An offer id arrives from a browser on a card the user
   * could have edited, so every resolve is scoped — an id belonging to someone
   * else resolves nothing rather than throwing. Required, unlike on the
   * predecessor, where one of the two call sites omitted it and was the single
   * place an offer could be resolved across accounts. */
  userId: string;
  /** The session an accepted offer opened. */
  startedThreadId?: string | null;
};

/**
 * Marks what became of an offer.
 *
 * Best-effort: swallows and logs. A person tapping a card is owed a session,
 * not an error about our bookkeeping — and there is nothing for them to retry.
 * The reward treats a missing outcome as unmeasured rather than as a refusal,
 * so a lost write costs one row of evidence and never distorts the rest.
 */
export async function resolveOfferOutcome(input: ResolveOfferInput): Promise<void> {
  try {
    await prisma.interventionOffer.updateMany({
      where: {
        id: input.offerId,
        profile: { users: { some: { id: input.userId } } },
      },
      data: {
        outcome: input.outcome,
        startedThreadId: input.startedThreadId ?? null,
        respondedAt: new Date(),
      },
    });
  } catch (err) {
    console.error("[interventions] failed to resolve offer outcome", err);
  }
}

/**
 * How long an offer keeps the embedding of the turn it answered.
 *
 * Thirty days, matching the window the near-miss clustering reads over, so the
 * two cannot drift into a state where the analysis silently narrows to
 * whatever retention allows.
 */
export const OFFER_EMBEDDING_RETENTION_DAYS = 30;

/** Nulls the stored embeddings past the retention window, keeping the rows —
 * the outcome is what the conversion metrics count, and it is not the part
 * with a clock on it. */
export async function purgeOfferEmbeddings(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - OFFER_EMBEDDING_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  // Raw because Prisma cannot express a predicate on an `Unsupported` column,
  // and because `updateMany` would need one to avoid rewriting rows already
  // cleared on an earlier run.
  return prisma.$executeRawUnsafe(
    `UPDATE "intervention_offer"
     SET "queryEmbedding" = NULL, "deliveryTextEmbedding" = NULL
     WHERE "createdAt" < $1
       AND ("queryEmbedding" IS NOT NULL OR "deliveryTextEmbedding" IS NOT NULL)`,
    cutoff,
  );
}

/**
 * How long an unanswered offer stays `pending` before it counts as ignored.
 *
 * Without this, `pending` becomes the largest bucket and every conversion rate
 * is wrong in the flattering direction. Seven days is long enough that a person
 * who comes back to a card mid-week is still counted as having accepted it.
 */
export const OFFER_PENDING_SWEEP_DAYS = 7;

/** Moves long-unanswered offers to `ignored`, and returns how many. An ignored
 * offer is a real outcome the reward reads — silence is information. */
export async function sweepStaleOffers(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - OFFER_PENDING_SWEEP_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.interventionOffer.updateMany({
    where: { outcome: "pending", createdAt: { lt: cutoff } },
    data: { outcome: "ignored", respondedAt: now },
  });
  return count;
}
