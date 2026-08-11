import { gateway } from "@ai-sdk/gateway";
import { generateImage, type JSONValue } from "ai";
import { prisma } from "@repo/db";

/**
 * Admin-only image generation for /library/articles article and technique detail-page
 * hero images (apps/web/src/features/admin/hero-images), sharing one
 * pipeline and model catalog across both — see `HeroImageKind` for the one
 * thing that differs between them (which prompt template applies). One
 * image per subject, rendered everywhere it appears (card, detail page,
 * OpenGraph) at a fixed 16:9-ish widescreen shape — there is no per-
 * viewport or per-mode (light/dark) variant.
 * Deliberately **not** routed through `run-llm.ts`: that wrapper's
 * `reserveCredits`/`settleHold`/`LlmUsage` machinery prices a user-facing
 * paid-tier feature against a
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

export type ArticleImageModelId = "imagen-4-ultra" | "gpt-image-2";

type ImageCallParams = {
  aspectRatio?: `${number}:${number}`;
  size?: `${number}x${number}`;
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
  params: ImageCallParams;
};

/**
 * The two image-only models admins can pick between. Pricing checked
 * 2026-08-09:
 * - Imagen 4 Ultra: flat $0.06/image, every size
 *   (https://ai.google.dev/gemini-api/docs/pricing — "Paid Tier ... $0.06
 *   for Imagen 4 Ultra"). `16:9` — was the desktop/OG slot before this
 *   became the one and only image, kept as the default shape.
 * - GPT Image 2: $0.053/image at "medium" quality, 1024x1024
 *   (https://developers.openai.com/api/docs/guides/image-generation —
 *   "$0.006 (Low), $0.053 (Medium), and $0.211 (High)"); the widescreen
 *   `1536x1024` size used here costs a little more per image, so $0.06 is
 *   used as a same-order-of-magnitude estimate rather than modeling every
 *   size × quality combination.
 */
export const MODEL_CATALOG: Record<ArticleImageModelId, ModelConfig> = {
  "imagen-4-ultra": {
    gatewayId: "google/imagen-4.0-ultra-generate-001",
    label: "Imagen 4 Ultra (Google)",
    costPerImageUsd: 0.06,
    params: { aspectRatio: "16:9" },
  },
  "gpt-image-2": {
    gatewayId: "openai/gpt-image-2",
    label: "GPT Image 2 (OpenAI)",
    costPerImageUsd: 0.06,
    params: { size: "1536x1024", providerOptions: { openai: { quality: "medium" } } },
  },
};

export const MODEL_LABELS: Record<ArticleImageModelId, string> = Object.fromEntries(
  Object.entries(MODEL_CATALOG).map(([id, config]) => [id, config.label]),
) as Record<ArticleImageModelId, string>;

export function estimateCostUsd(model: ArticleImageModelId, imageCount: number): number {
  return imageCount * MODEL_CATALOG[model].costPerImageUsd;
}

/** Reverse lookup from a stored `ArticleImage`/`TechniqueImage.model` value
 * (the Gateway id `generateHeroImage` persists, e.g.
 * `"google/imagen-4.0-ultra-generate-001"`) back to its per-image cost —
 * those rows never stored the shorter `ArticleImageModelId` catalog key, so
 * totaling historical spend (the images admin page) needs to go the other
 * direction. `undefined` for a Gateway id outside `MODEL_CATALOG` (a model
 * removed from the catalog after images were generated with it). */
const COST_BY_GATEWAY_ID: Record<string, number> = Object.fromEntries(
  Object.values(MODEL_CATALOG).map((config) => [config.gatewayId, config.costPerImageUsd]),
);

export function costForGatewayModel(gatewayId: string): number | undefined {
  return COST_BY_GATEWAY_ID[gatewayId];
}

/** Which content type a hero image is for — `/library/articles` article vs
 * technique detail page. Each gets its own prompt template (`HERO_PROMPT_TEMPLATES`
 * below): same shared design language, different framing of what the
 * invented object *is*, so the two surfaces don't end up reading as one
 * undifferentiated image set. */
export type HeroImageKind = "article" | "technique";

/** Design language shared by every generated hero image, regardless of
 * kind — the "how" that keeps the whole set reading as one consistent
 * illustration style. Interpolated into both templates below rather than
 * duplicated, so a house-style tweak only happens in one place.
 *
 * House style (as of the 2026-08-10 art-direction pivot, refined
 * 2026-08-10 against a reference set): a contemporary editorial vector
 * style built on conceptual surrealism — dramatic scale manipulation,
 * figures merged with landscapes, negative-space silhouettes — with a
 * heavy risograph/stippled grain texture, replacing both the earlier
 * naive-ink-line style and the first flat-color pass at this pivot (which
 * leaned too literal/diagrammatic; see `SHARED_WHAT_TO_AVOID`'s ban on
 * technical-diagram rendering). Palette pulled from
 * `apps/web/app/globals.css`'s design tokens (`--background`/`--primary`)
 * plus a curated supporting palette — see `HOUSE_PALETTE`'s doc comment for
 * why hex values never appear in the prompt text itself, only in comments
 * here. */
const SHARED_DESIGN_PHILOSOPHY =
  "The only rendering treatment permitted for any object or figure " +
  "anywhere in the image is a straight-angled flat silhouette — " +
  "front-on, exact side profile, or directly from behind. Nothing is " +
  "ever drawn in three-quarter view, at any perspective angle, or in " +
  "any other rendering style; every single object in the scene, with " +
  "no exceptions, is one of those three straight-angled silhouettes. " +
  "A contemporary editorial vector illustration built on conceptual " +
  "surrealism: symbolic, metaphorical composition instead of realism. " +
  "Use dramatic scale manipulation and merged forms rather than a " +
  "literal diagram — a small figure might stand on, climb, or interact " +
  "with a dramatically oversized version of an object central to the " +
  "motif; a head or body profile can appear as a cut negative-space " +
  "silhouette within a landscape, cloud, or object shape rather than a " +
  "solid outline that simply contains everything; multiple elements can " +
  "merge into one unified shape or shared negative space. Choose " +
  "whichever device best fits the subject rather than repeating the same " +
  "composition every time. The whole scene is a flat 2D orthographic " +
  "elevation, like a technical side-view drawing or a shadow-puppet " +
  "silhouette theater, with zero perspective: no vanishing point, no " +
  "converging lines, no depth recession, no isometric or oblique " +
  "projection, no foreshortening. Every figure and object is drawn " +
  "strictly front-on, in exact flat profile, or from directly behind — " +
  "pick whichever of those three reads best. The object itself is free " +
  "to be posed or rotated at any angle within that flat view — a ruler " +
  "tilted diagonally up the canvas, a figure leaning, a shape rotated " +
  "45 degrees are all fine — as long as the *camera* stays exactly " +
  "side-on, front-on, or back-on to it: every point on the object " +
  "still sits at the same fixed distance from the viewer, so it reads " +
  "as a flat silhouette pressed against a sheet of glass, just rotated " +
  "in place, never as a 3D object turned toward or away from camera. " +
  "The giveaway to avoid: if any part of the object would need to be " +
  "drawn smaller because it's further from the viewer than another " +
  "part, that's forbidden depth, not an allowed in-plane tilt. Beyond " +
  "camera angle, objects also carry zero implied thickness or volume: " +
  "draw every object as a single flat silhouette shape with one " +
  "visible face and one flat fill, like a paper cutout or a shadow " +
  "puppet — never a second, beveled, or shaded 'side' face showing an " +
  "edge or thickness, never a rolled or coiled end drawn as a visible " +
  "ellipse or tube opening, never a cast drop shadow implying it sits " +
  "on a ground plane. If a shape has been drawn such that it looks " +
  "like it could be picked up and turned around to reveal another " +
  "side, it has depth and must be flattened. Every " +
  "object depicted is abstracted down to the bare minimum that still " +
  "reads as that object — ask how little can be shown and still be " +
  "recognized, then remove more. A ruler is one plain flat bar of " +
  "solid color with maybe half a dozen short tick marks near one end " +
  "and nothing else — no wood grain, no material texture pattern, no " +
  "numerals along it, no folding/rolling mechanism drawn in detail, no " +
  "coil. A car is a rounded rectangle body with two circles for " +
  "wheels, nothing under the hood. A book is a rectangle with one line " +
  "for the spine. Never render a surface material pattern (wood grain, " +
  "fabric weave, brushed metal, etc.) on any object — the only texture " +
  "anywhere is the flat grain/stipple overlay described below, applied " +
  "uniformly across the whole image, not drawn per-object as a " +
  "material. " +
  "Strip every part that isn't load-bearing for recognition before " +
  "adding any decorative or explanatory detail. Shapes " +
  "are clean, simplified, geometric-" +
  "and-organic vector silhouettes, softened everywhere by heavy grain, " +
  "noise, and stippling — a printed, risograph, screen-printed texture. " +
  "Every shape's fill is either a flat semi-transparent color, so " +
  "overlapping shapes visibly blend into new colors where they cross, " +
  "or a soft gradient — never a single fully opaque flat color with no " +
  "transparency or gradient — with the grain/stippling texture layered " +
  "on top of that fill. Backgrounds stay minimal — plain off-white, " +
  "cream, or deep navy — so the bold forms and negative space do the " +
  "work. Human " +
  "figures, where they appear, are stylized with exaggerated " +
  "proportions: long, elegant limbs, sharp fingers, dynamic or " +
  "acrobatic poses. Facial features are simplified to almost nothing — " +
  "often omitting eyes, nose, or mouth entirely — gesture and pose carry " +
  "the meaning, not expression. Fine black ink linework is used " +
  "sparingly for interior texture only — plant veins, hair strands, " +
  "garment folds — never as the primary outline style.";

const SHARED_WHAT_TO_AVOID =
  "The only permitted treatment for any object or figure is a " +
  "straight-angled flat silhouette (front-on, exact side profile, or " +
  "directly from behind) — no three-quarter view, no perspective " +
  "angle, no other rendering style, for any object in the scene, ever. " +
  "No literal text, lettering, numerals, hex color codes, color-swatch " +
  "labels, watermarks, logos, or any typography anywhere in the image — " +
  "render every color as color, never as a written code, name, or label " +
  "on or near a shape. No photorealism, no 3D renders, no glossy CGI. " +
  "No perspective, no vanishing point, no converging or receding lines, " +
  "no depth recession, no isometric or oblique projection, no " +
  "foreshortening, no diagonal camera angle of any kind — the camera " +
  "itself is always exactly side-on, front-on, or back-on to whatever " +
  "it's looking at. A diagonally *posed* object (a tilted ruler, a " +
  "leaning figure, a rotated shape) is fine — a diagonally *viewed* " +
  "one is not: nothing gets smaller or narrower because it's further " +
  "from the viewer than another part of the same object. No implied " +
  "thickness or volume on any object — no beveled or shaded second " +
  "'side' face showing an edge or depth, no rolled/coiled end drawn as " +
  "a visible ellipse or tube opening, no cast drop shadow implying a " +
  "ground plane beneath it. Every object is one flat silhouette, one " +
  "visible face, like a paper cutout — nothing that looks like it " +
  "could be picked up and turned around. No " +
  "fully opaque, flat, untransparent solid fill on any shape — every " +
  "fill is either semi-transparent (so overlaps blend) or a gradient. " +
  "No drawn border, frame, card, panel, or " +
  "vignette around the motif — the illustration fills the canvas edge to " +
  "edge; any framing is the app UI's job, not the image's. No literal " +
  "technical diagram: no measurement numbers, no dials with readable " +
  "gauges, no labeled mechanical parts, no calibration marks covering " +
  "an object's full length — a few simple tick marks near one end of " +
  "something like a ruler, just enough to signal 'this is a ruler,' " +
  "are fine; ticks running the entire length like an actual " +
  "measuring tool, or any other exhaustively-rendered mechanical " +
  "detail, is not. Even an instrument-shaped motif should read as a " +
  "stylized, invented object reduced to its minimum recognizable form, " +
  "not a manual illustration. No surface material pattern drawn on any " +
  "object — no wood grain, no fabric weave, no brushed-metal lines, no " +
  "per-object texture of any kind; texture comes only from the single " +
  "uniform grain/stipple overlay across the whole image. No corporate " +
  "flat icon art, no childish cartoon characters. No detailed, " +
  "expressive, or identifiable human face. No cluttered, busy " +
  "composition, no over-rendered or excessively detailed objects — " +
  "negative space is part of the design, not empty space left over to " +
  "fill in.";

/** The one house palette every generated image uses, describing color by
 * name only — never by hex value. An earlier version of this prompt
 * spelled out hex codes (`#e8432b` etc.) inline, and the image model
 * started rendering those codes as literal text/labels stamped onto the
 * illustration (see the 2026-08-10 art-direction refinement's reference
 * generations). The app's own `--background`/`--primary` tokens
 * (`apps/web/app/globals.css`, `:root` — see that file for the actual hex
 * values, kept here only in this comment) still anchor the canvas and the
 * lead brand accent — `--primary` (#e8432b) reads as a warm red-orange/
 * vermilion — described in prose below so the model never has a code to
 * copy. The rest is a curated supporting palette of up to four more accent
 * hues, matching the reference illustration set this style is modeled on:
 * warm earthy neutrals balanced against a restrained set of bold accents.
 * One palette for every image regardless of where it's displayed — a
 * generated image is a self-contained illustration with its own painted
 * background, not something that needs to match the light/dark theme of
 * the page it sits on. */
const HOUSE_PALETTE =
  "Canvas background in a warm off-white or oatmeal cream. A restrained, " +
  "curated palette: warm earthy neutrals (oatmeal, mustard, olive, warm " +
  "brown) as the base, balanced against the app's signature warm " +
  "red-orange (vermilion) as the one lead accent that recurs in every " +
  "image, most prominently on the single most important element of the " +
  "motif. Alongside it, up to four more accent colors may appear from " +
  "this same curated family: deep indigo or navy, powder blue, muted " +
  "dusty pink, soft olive-green. Five accent colors at most, the lead " +
  "red-orange always included and always the most prominent; fill any " +
  "remaining shapes in the muted earthy neutrals so the accents still " +
  "read as accents against a calmer field. Every shape is filled with " +
  "semi-transparent color or a soft gradient, never a flat opaque fill, " +
  "and softened by heavy grain, noise, and stippling on top of that.";

/**
 * The two prompt templates, one per `HeroImageKind`. `{WHAT}` is the one
 * per-subject slot — an admin-authored brief of what the motif should
 * depict (`Article.imagePrompt`/`Technique.imagePrompt`, written from that
 * record's edit page).
 *
 * The two kinds share `SHARED_DESIGN_PHILOSOPHY`/`SHARED_WHAT_TO_AVOID`
 * (the house style) but differ in how the motif is framed: an article's
 * motif is a symbolic scene for the feeling or problem the article is
 * about; a technique's motif is the same conceptual-surrealist approach
 * built around an invented instrument or action, aimed at a different
 * read.
 */
const HERO_PROMPT_TEMPLATES: Record<HeroImageKind, string> = {
  article:
    "You are generating an editorial illustration for a mental health " +
    "article. The motif is a visual metaphor for the feeling or problem " +
    "this article is about, built as conceptual surrealism the way a " +
    "longform magazine's commissioned illustration would: {WHAT}\n\n" +
    "DESIGN PHILOSOPHY\n" +
    SHARED_DESIGN_PHILOSOPHY +
    "\n\n" +
    "PALETTE\n" +
    HOUSE_PALETTE +
    "\n\n" +
    "WHAT TO AVOID\n" +
    SHARED_WHAT_TO_AVOID +
    "\n\n" +
    "OUTPUT\n" +
    "A single contemporary editorial vector illustration of the motif " +
    "described above, filling the canvas edge to edge with no border or " +
    "frame, as if it were one image in a consistent illustrated series " +
    "for a calm, modern mental health app.",
  technique:
    "You are generating an editorial illustration for a therapeutic " +
    "technique's detail page. The motif follows the same conceptual-" +
    "surrealist approach as the article style, built around an invented " +
    "physical instrument or action that embodies how this technique " +
    "works: {WHAT}\n\n" +
    "DESIGN PHILOSOPHY\n" +
    SHARED_DESIGN_PHILOSOPHY +
    " Keep the instrument stylized and suggestive rather than a usable " +
    "technical diagram — no labeled parts, no readable mechanism, no " +
    "measurement markings, dials, or hardware detail; it should feel " +
    "like a surreal scene about the technique, not a manual for it.\n\n" +
    "PALETTE\n" +
    HOUSE_PALETTE +
    "\n\n" +
    "WHAT TO AVOID\n" +
    SHARED_WHAT_TO_AVOID +
    "\n\n" +
    "OUTPUT\n" +
    "A single contemporary editorial vector illustration of the invented " +
    "instrument and scene described above, filling the canvas edge to " +
    "edge with no border or frame, as if it were one image in a " +
    "consistent illustrated series for a calm, modern mental health app.",
};

export function buildHeroImagePrompt(kind: HeroImageKind, imagePrompt: string): string {
  return HERO_PROMPT_TEMPLATES[kind].replace("{WHAT}", imagePrompt.trim());
}

export type GeneratedHeroImage = {
  bytes: Uint8Array;
  mediaType: string;
  prompt: string;
  model: string;
};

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

  const result = await generateImage({
    model: gateway.imageModel(config.gatewayId),
    prompt,
    ...config.params,
  });

  try {
    await prisma.llmUsage.create({
      data: {
        feature: "admin-image",
        model: config.gatewayId,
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
    model: config.gatewayId,
  };
}
