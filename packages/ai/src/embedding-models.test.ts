import { describe, expect, it } from "vitest";
import {
  DEFAULT_EMBEDDING_MODEL_ID,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODELS,
  estimateReembedCostUsd,
  findEmbeddingModel,
  isAllowedEmbeddingModel,
} from "./embedding-models";

/**
 * The dimension lock, as a test.
 *
 * `TechniqueCue.embedding` is `vector(1536)`, and the allowlist is what
 * guarantees a selected model fits it — membership is the check, so the check
 * is only as good as the list. This is the assertion that makes adding a
 * 1024-dimension model to it a failing build rather than a raw-SQL error from
 * inside somebody's bulk embed, or worse: a query vector of the wrong width
 * taking down live search.
 */
describe("the embedding allowlist", () => {
  it("only contains models that produce the column's width", () => {
    for (const model of EMBEDDING_MODELS) {
      const asked = model.providerOptions?.openai?.dimensions;
      const produced = asked ?? model.nativeDimensions;
      expect(produced, `${model.id} would produce ${produced} dimensions`).toBe(
        EMBEDDING_DIMENSIONS,
      );
    }
  });

  it("asks for the width whenever a model is not natively that wide", () => {
    // The other half of the same invariant. A model listed with a native width
    // of 3072 and no provider options would pass the check above by reading
    // `nativeDimensions`, so the two assertions are not redundant.
    for (const model of EMBEDDING_MODELS) {
      if (model.nativeDimensions === EMBEDDING_DIMENSIONS) continue;
      expect(
        model.providerOptions?.openai?.dimensions,
        `${model.id} is natively ${model.nativeDimensions}d and must ask for ${EMBEDDING_DIMENSIONS}`,
      ).toBe(EMBEDDING_DIMENSIONS);
    }
  });

  it("has a default that is in the list", () => {
    expect(findEmbeddingModel(DEFAULT_EMBEDDING_MODEL_ID)).not.toBeNull();
  });

  it("has no duplicate ids", () => {
    const ids = EMBEDDING_MODELS.map((model) => model.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every entry a price and a note", () => {
    // Both are rendered before an admin invalidates the whole index. A blank
    // note is a picker that says nothing about why one option differs from
    // another, and a zero price is a confirmation dialog that says the
    // operation is free.
    for (const model of EMBEDDING_MODELS) {
      expect(model.costUsdPer1MTokens).toBeGreaterThan(0);
      expect(model.note.length).toBeGreaterThan(20);
    }
  });

  it("rejects anything not in the list", () => {
    expect(isAllowedEmbeddingModel("openai/text-embedding-3-small")).toBe(true);
    expect(isAllowedEmbeddingModel("mistral/mistral-embed")).toBe(false);
    expect(isAllowedEmbeddingModel("")).toBe(false);
  });
});

describe("estimateReembedCostUsd", () => {
  it("scales with the catalogue", () => {
    const one = estimateReembedCostUsd(333, DEFAULT_EMBEDDING_MODEL_ID);
    const two = estimateReembedCostUsd(666, DEFAULT_EMBEDDING_MODEL_ID);
    expect(two).toBeCloseTo(one * 2, 12);
    // The number a confirmation dialog will show for the shipped default and a
    // catalogue this size: cents, not dollars. Worth pinning — if this ever
    // reads in dollars, either the estimate or the price table is wrong.
    expect(one).toBeLessThan(0.01);
  });

  it("returns zero for a model that is not allowed", () => {
    // Rather than guessing a price. The save path rejects the id anyway, so a
    // cost estimate for it would be a number describing something that cannot
    // happen.
    expect(estimateReembedCostUsd(333, "mistral/mistral-embed")).toBe(0);
  });
});
