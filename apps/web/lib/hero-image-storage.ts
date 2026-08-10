import { put } from "@vercel/blob";

/** The two content kinds that generate hero images through the same
 * pipeline (`@repo/ai/admin-image`) — sets the blob pathname prefix so a
 * /learn article and a technique with the same slug never collide. */
export type HeroImageKind = "learn" | "techniques";

/**
 * Uploads a generated hero image (a /learn article's, or a technique's) to
 * the "camic-blob" Vercel Blob store (public access — these are served
 * straight into public pages) and returns its public URL. Pathname is
 * deterministic (`{kind}/{slug}.png`) with `allowOverwrite`, so
 * regenerating a subject's image replaces the same object instead of
 * accumulating orphaned blobs under a random suffix.
 *
 * Because of `allowOverwrite`, the pathname (and therefore the CDN/browser-
 * cached URL) stays identical across a regenerate — overwriting the blob's
 * bytes server-side does nothing to what a cached response serves at that
 * URL. Solved at the call site instead of here: every `<img>` that renders
 * this `url` appends a cache-busting `?v=` (the row's `updatedAt`), which
 * forces a fresh fetch on every regenerate regardless of `Cache-Control` —
 * see `hero-image-thumbnail.tsx`, `article-thumbnail.tsx`, and
 * `technique-thumbnail.tsx`. That's sufficient on its own, so this
 * deliberately leaves `cacheControlMaxAge` at its default (one month):
 * nothing today renders the bare `url` without the query param, and
 * there's no reason to trade away normal CDN caching for a problem the
 * query param already prevents.
 *
 * Passes `BLOB_READ_WRITE_TOKEN` explicitly when set: `@vercel/blob`'s auth
 * resolution (`resolveBlobAuth`) checks an explicit `token` option *before*
 * falling back to OIDC (`BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`), so this
 * bypasses OIDC entirely rather than needing it enabled per-environment on
 * the store — which local dev hit ("OIDC is enabled for this project, but
 * not for the 'development' environment"). `undefined` here is a no-op
 * (falls through to whatever `put()` resolves on its own), so this works
 * unchanged if OIDC ever gets enabled for Development and the token is
 * removed.
 */
export async function uploadHeroImage(args: {
  kind: HeroImageKind;
  slug: string;
  bytes: Uint8Array;
  mediaType: string;
}): Promise<string> {
  const extension = args.mediaType.split("/")[1] || "png";
  const pathname = `${args.kind}/${args.slug}.${extension}`;

  const blob = await put(pathname, Buffer.from(args.bytes), {
    access: "public",
    contentType: args.mediaType,
    allowOverwrite: true,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });

  return blob.url;
}
