import "server-only";
import { APICallError, generateImage } from "ai";
import { prisma } from "@repo/db";
import { azure } from "./azure";
import {
  MODEL_CATALOG,
  buildHeroImagePrompt,
  type ArticleImageModelId,
  type GeneratedHeroImage,
  type HeroImageKind,
} from "./admin-image";

/**
 * Server-only counterpart to `./admin-image` — split out so that module can
 * stay Prisma-free for client bundling (see `packages/ai/AGENTS.md`).
 * Deliberately **not** routed through `run-llm.ts`: that wrapper's
 * `reserveCredits`/`settleHold`/`LlmUsage` machinery prices a user-facing
 * paid-tier feature against a `Profile`'s credit balance, keyed by token
 * counts. An admin generating a CMS asset has neither — no `Profile` to
 * charge, and an image is priced per-generation, not per-token. Calling
 * `generateImage` directly here is the sanctioned exception, not an
 * oversight; see packages/ai/AGENTS.md.
 */

/**
 * Generates the one hero image for a (kind, subject, model) combination.
 * Callers decide how many subjects to generate for and upload each result
 * themselves — this function makes exactly one model call per invocation,
 * no batching, so a failure on one subject never rolls back the others.
 */
export async function generateHeroImage(args: {
  kind: HeroImageKind;
  imagePrompt: string;
  model: ArticleImageModelId;
}): Promise<GeneratedHeroImage> {
  const prompt = buildHeroImagePrompt(args.kind, args.imagePrompt);
  const config = MODEL_CATALOG[args.model];

  let result: Awaited<ReturnType<typeof generateImage>>;
  try {
    result = await generateImage({
      model: azure.image(config.deploymentId),
      prompt,
      ...config.params,
    });
  } catch (err) {
    // A 404 means the deployment doesn't exist on the Azure resource (e.g.
    // `gpt-image-2` before its quota was granted). Callers show `message` to
    // the admin per image, so say that rather than Azure's raw error body.
    if (APICallError.isInstance(err) && err.statusCode === 404) {
      throw new Error(
        `The "${config.deploymentId}" image deployment isn't available on Azure yet — image generation is off until it's deployed.`,
        { cause: err },
      );
    }
    throw err;
  }

  try {
    await prisma.llmUsage.create({
      data: {
        feature: "admin-image",
        model: config.deploymentId,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        costMicroUsd: Math.round(config.costPerImageUsd * 1_000_000),
      },
    });
  } catch (err) {
    console.error("Failed to record image generation usage", err);
  }

  return {
    bytes: result.image.uint8Array,
    mediaType: result.image.mediaType ?? "image/png",
    prompt,
    model: config.deploymentId,
  };
}
