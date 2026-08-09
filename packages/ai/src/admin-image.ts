import { gateway } from "@ai-sdk/gateway";
import { generateImage, type JSONValue } from "ai";

/**
 * Admin-only image generation for /learn article hero images
 * (apps/web/src/features/admin/learn-images). Deliberately **not** routed
 * through `run-llm.ts`: that wrapper's `reserveCredits`/`settleHold`/
 * `LlmUsage` machinery prices a user-facing paid-tier feature against a
 * `Profile`'s credit balance, keyed by token counts (`MAX_OUTPUT_TOKENS`,
 * `CREDIT_ESTIMATES`). An admin generating a CMS asset has neither — no
 * `Profile` to charge, and an image is priced per-generation, not per-token.
 * Calling `generateImage` directly here is the sanctioned exception, not an
 * oversight; see packages/ai/CLAUDE.md.
 *
 * Only **image-only** models (the Gateway's `getAvailableModels()` reports
 * `modelType: "image"`) work with `generateImage`/`gateway.imageModel()` —
 * multimodal LLMs the Gateway exposes as `modelType: "language"` (Nano
 * Banana Pro, `google/gemini-3-pro-image`) reject it outright
 * (`GatewayInvalidRequestError: ... is a language model, not an image
 * model`) and need `generateText` + `result.files` instead, a different
 * call shape this file doesn't implement. Verified live against the
 * Gateway's own catalog (`gateway.getAvailableModels()`), not assumed from
 * docs — the Gateway's model-type split isn't consistently documented.
 */

export type ArticleViewport = "desktop" | "tablet" | "mobile";
export type ArticleImageMode = "light" | "dark";
export type ArticleImageModelId = "imagen-4-ultra" | "gpt-image-2";

type AspectRatio = `${number}:${number}`;
type ImageSize = `${number}x${number}`;

type ImageCallParams = {
  aspectRatio?: AspectRatio;
  size?: ImageSize;
  providerOptions?: Record<string, Record<string, JSONValue>>;
};

type ModelConfig = {
  gatewayId: string;
  label: string;
  /** Flat per-image USD, hand-verified against the provider's own pricing
   * page (see each entry) — the Gateway's `getAvailableModels()` reports
   * $0 input/output for every non-OpenAI image-only model, so there's no
   * live per-token rate to compute this from. */
  costPerImageUsd: number;
  buildParams: (viewport: ArticleViewport) => ImageCallParams;
};

/** Imagen 4's aspect ratios (`1:1, 3:4, 4:3, 9:16, 16:9`) happen to cover
 * all three viewport shapes exactly — no remapping needed. */
const IMAGEN_ASPECT_RATIOS: Record<ArticleViewport, AspectRatio> = {
  desktop: "16:9",
  tablet: "4:3",
  mobile: "3:4",
};

/** GPT Image 2 takes an explicit pixel size, not an aspect ratio — its
 * supported sizes are exactly these three (1024x1024, 1536x1024,
 * 1024x1536), which is what makes them the viewport shapes here rather
 * than a closer match to 16:9/4:3/3:4. */
const GPT_IMAGE_SIZES: Record<ArticleViewport, ImageSize> = {
  desktop: "1536x1024",
  tablet: "1024x1024",
  mobile: "1024x1536",
};

/**
 * The two image-only models admins can pick between. Pricing checked
 * 2026-08-09:
 * - Imagen 4 Ultra: flat $0.06/image, every size
 *   (https://ai.google.dev/gemini-api/docs/pricing — "Paid Tier ... $0.06
 *   for Imagen 4 Ultra").
 * - GPT Image 2: $0.053/image at "medium" quality, 1024x1024
 *   (https://developers.openai.com/api/docs/guides/image-generation —
 *   "$0.006 (Low), $0.053 (Medium), and $0.211 (High)"); the two
 *   non-square sizes used here cost a little more per image, so $0.06 is
 *   used uniformly as a same-order-of-magnitude estimate rather than
 *   modeling all six (viewport × quality) combinations.
 */
export const MODEL_CATALOG: Record<ArticleImageModelId, ModelConfig> = {
  "imagen-4-ultra": {
    gatewayId: "google/imagen-4.0-ultra-generate-001",
    label: "Imagen 4 Ultra (Google)",
    costPerImageUsd: 0.06,
    buildParams: (viewport) => ({ aspectRatio: IMAGEN_ASPECT_RATIOS[viewport] }),
  },
  "gpt-image-2": {
    gatewayId: "openai/gpt-image-2",
    label: "GPT Image 2 (OpenAI)",
    costPerImageUsd: 0.06,
    buildParams: (viewport) => ({
      size: GPT_IMAGE_SIZES[viewport],
      providerOptions: { openai: { quality: "medium" } },
    }),
  },
};

export const MODEL_LABELS: Record<ArticleImageModelId, string> = Object.fromEntries(
  Object.entries(MODEL_CATALOG).map(([id, config]) => [id, config.label]),
) as Record<ArticleImageModelId, string>;

export function estimateCostUsd(model: ArticleImageModelId, imageCount: number): number {
  return imageCount * MODEL_CATALOG[model].costPerImageUsd;
}

export const VIEWPORT_LABELS: Record<ArticleViewport, string> = {
  desktop: "Desktop — 16:9",
  tablet: "Tablet — 4:3",
  mobile: "Mobile — 3:4",
};

export const MODE_LABELS: Record<ArticleImageMode, string> = {
  light: "Light",
  dark: "Dark",
};

/**
 * The house style for every generated article image, with `{MOTIF}` as the
 * one slot an admin fills in per article and `{LIGHTING}` swapped per
 * `ArticleImageMode`. Kept as one shared template (rather than a free-text
 * prompt per image) so the whole set of generated hero images reads as one
 * consistent illustration style instead of a grab bag of unrelated looks —
 * light and dark stay the same motif and composition, lit differently, the
 * same way the two theme variants of a UI are the same layout re-skinned.
 */
export const BASE_PROMPT_TEMPLATE =
  "A classical 19th-century oil painting on canvas, a museum-quality " +
  "landscape masterpiece in the Hudson River School tradition of Albert " +
  "Bierstadt or Frederic Church, painted circa 1860. {MOTIF}, rendered as " +
  "a small, distant detail within a vast, epic landscape — never a " +
  "close-up, never a tight crop, never a foreground subject filling the " +
  "frame. The composition always looks out across a huge, sweeping " +
  "horizon and long, hazy distances: a clear foreground, a middle ground, " +
  "and a far horizon line, with deep atmospheric perspective receding for " +
  "miles into the haze. The vantage point is natural and straight, the " +
  "way a person standing on a ridge would actually see it — no fisheye or " +
  "ultra-wide-angle bulge or bend to the horizon and no compressed " +
  "telephoto flattening either, just an ordinary, believable eye-level or " +
  "gently elevated viewpoint with true, undistorted perspective lines. " +
  "{LIGHTING} This is a physical antique oil " +
  "painting, not a digital illustration: thick, confident brushstrokes " +
  "are visible across the entire canvas, paint applied in layers upon " +
  "layers so ridges and peaks of impasto texture catch the light, " +
  "palette-knife-thick paint in the foreground, and canvas weave showing " +
  "through thinner passages. Even the sky and water carry visible " +
  "directional brushwork and built-up texture — never a smooth, " +
  "airbrushed, or flat gradient. Every stroke is distinct enough to see " +
  "how the painting was built up layer by layer, with the aged patina, " +
  "fine surface craquelure, and warm varnish sheen of a genuine antique " +
  "canvas. No photographic realism, no smooth digital rendering, no " +
  "3D-rendered look, no clean vector shapes, no close-up framing, no " +
  "tight angle, no macro shot. No figures, no structures, no vehicles, " +
  "no text, no signature, no watermark.";

const LIGHTING_BY_MODE: Record<ArticleImageMode, string> = {
  light:
    "Rendered with warm, golden, romantic light and soft atmospheric haze — " +
    "colors are rich but never oversaturated, palette leaning toward warm " +
    "gold, peach, soft pink, and pale blue, with muted lavender-blue in " +
    "anything distant.",
  dark:
    "Rendered at clear night, lit by a luminous moon and star-filled sky, " +
    "with soft atmospheric haze — colors are rich but never oversaturated, " +
    "palette leaning toward deep indigo, midnight blue, and cool silver, " +
    "with pale moonlight on anything close and muted blue-black in anything " +
    "distant.",
};

export function buildArticleImagePrompt(motif: string, mode: ArticleImageMode): string {
  return BASE_PROMPT_TEMPLATE.replace("{MOTIF}", motif.trim()).replace(
    "{LIGHTING}",
    LIGHTING_BY_MODE[mode],
  );
}

export type GeneratedArticleImage = {
  bytes: Uint8Array;
  mediaType: string;
  prompt: string;
  model: string;
};

/**
 * Generates one hero image for one (article, viewport, mode, model)
 * combination. Callers decide how many combinations to generate and upload
 * each result themselves — this function makes exactly one model call per
 * invocation, no batching, so a failure on one combination never rolls back
 * the others.
 */
export async function generateArticleImage(args: {
  motif: string;
  viewport: ArticleViewport;
  mode: ArticleImageMode;
  model: ArticleImageModelId;
}): Promise<GeneratedArticleImage> {
  const prompt = buildArticleImagePrompt(args.motif, args.mode);
  const config = MODEL_CATALOG[args.model];
  const params = config.buildParams(args.viewport);

  const result = await generateImage({
    model: gateway.imageModel(config.gatewayId),
    prompt,
    ...params,
  });

  return {
    bytes: result.image.uint8Array,
    mediaType: result.image.mediaType ?? "image/png",
    prompt,
    model: config.gatewayId,
  };
}
