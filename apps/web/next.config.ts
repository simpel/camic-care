import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs";

/**
 * The single Vercel Blob hostname `next/image` is allowed to optimize from.
 *
 * Resolution order, most explicit first:
 *  1. `BLOB_PUBLIC_HOSTNAME` — set this to pin the host outright.
 *  2. `BLOB_READ_WRITE_TOKEN` — Vercel's Blob integration injects this into
 *     every environment it is enabled for. Its format is
 *     `vercel_blob_rw_<STORE_SUFFIX>_<secret>`, and `<STORE_SUFFIX>`
 *     lowercased *is* the public subdomain, so the correct host can be
 *     derived without a second env var to keep in sync.
 *  3. Neither set — fall back to the platform-wide wildcard and warn, so an
 *     environment without Blob credentials (a contributor's local build)
 *     still renders hero images instead of 400-ing on every one of them.
 *     The warning is the prompt to set option 1.
 */
function blobImageHostname(): string | null {
	const explicit = process.env.BLOB_PUBLIC_HOSTNAME;
	if (explicit) return explicit;

	const storeSuffix = process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3];
	if (storeSuffix) return `${storeSuffix.toLowerCase()}.public.blob.vercel-storage.com`;

	console.warn(
		"[next.config] Neither BLOB_PUBLIC_HOSTNAME nor BLOB_READ_WRITE_TOKEN is set — " +
			"falling back to a wildcard next/image remote pattern that matches every Vercel " +
			"Blob store. Set BLOB_PUBLIC_HOSTNAME to pin it to this project's store.",
	);
	return "**.public.blob.vercel-storage.com";
}

// Resolved once at config load, not per access — `blobImageHostname` warns as
// a side effect and must not do so twice.
const BLOB_IMAGE_HOSTNAME = blobImageHostname();

const nextConfig: NextConfig = {
	pageExtensions: ["ts", "tsx", "md", "mdx"],
	env: {
		NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV ?? "",
	},
	// @hookform/resolvers doesn't declare `zod` as a dependency (its zod
	// adapter imports the bare specifier `zod/v4/core` and relies on Node's
	// walk-up resolution to find whatever `zod` the consuming app installed).
	// Turbopack resolves per-package instead of walking up, so that phantom
	// import fails with "Module not found: Can't resolve 'zod/v4/core'" —
	// see https://github.com/colinhacks/zod/issues/4879 (open, unresolved
	// upstream as of zod 4.3.5 / Jan 2026). Re-pointing the alias at the same
	// specifier forces Turbopack to re-resolve it from this app's own root,
	// where `zod` is a real, correctly versioned dependency.
	turbopack: {
		resolveAlias: {
			"zod/v4/core": "zod/v4/core",
		},
	},
	// Next 16.2.0's own internal build-time typecheck (verifyAndRunTypeScript,
	// run in a worker) has a bug in this pnpm workspace that makes it report
	// `typescript`/@types/* as "not installed" even though they resolve fine —
	// see the file's `check-types` script (plain `tsc --noEmit`) and CI, which
	// already gate merges on real type errors. Disabling Next's redundant,
	// broken internal pass is the supported way to skip just that duplicate
	// check without skipping type safety.
	typescript: {
		ignoreBuildErrors: true,
	},
	// Admin-generated hero images (lib/hero-image-storage.ts) live in the
	// "camic-blob" Vercel Blob store, served from a per-store subdomain of
	// blob.vercel-storage.com.
	//
	// Pinned to this project's own store rather than wildcarded. A
	// `**.public.blob.vercel-storage.com` pattern matches *every* Vercel Blob
	// store on the platform, not just ours — anyone with a free Vercel account
	// could host a file there and push it through this app's /_next/image
	// endpoint, which turns the optimizer into a decode-anything proxy. That
	// is what made the August 2026 libheif/AVIF RCE (GHSA-2xp9-vwfh-vxw4)
	// reachable here; `next@16.3.3` closes that specific bug by disabling AVIF
	// optimization, but the open-host pattern is worth closing on its own.
	images: {
		remotePatterns: BLOB_IMAGE_HOSTNAME
			? [{ protocol: "https", hostname: BLOB_IMAGE_HOSTNAME }]
			: [],
	},
	// Vercel adds none of these by default, and nothing else here was adding
	// them either — so the app shipped clickjackable, MIME-sniffable, and
	// leaking full URLs in cross-origin Referers.
	//
	// Everything here is safe to turn on without per-page tuning. A *full*
	// Content-Security-Policy is not, and is deliberately left out: the script
	// policy has to be reconciled with seven `dangerouslySetInnerHTML` JSON-LD
	// blocks, GSAP, and Sentry's tunnel route, which is a report-only rollout
	// of its own rather than something to bundle in here where getting it
	// wrong breaks the app silently. Only `frame-ancestors` ships now, since
	// it governs framing rather than script and needs no such reconciliation.
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					// Two years + preload: the app is HTTPS-only on Vercel and has
					// no HTTP-only subdomain to strand.
					{
						key: "Strict-Transport-Security",
						value: "max-age=63072000; includeSubDomains; preload",
					},
					{ key: "X-Content-Type-Options", value: "nosniff" },
					// Sends the full URL same-origin, bare origin cross-origin.
					// Matters more than usual here: a path like
					// /library/techniques/{slug} is a statement about what someone
					// was reading, and should not ride along in a Referer to a
					// third party.
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
					// `frame-ancestors 'none'` rather than X-Frame-Options: the
					// modern equivalent, and it is the one CSP directive with no
					// inline-script tuning to do, so it can land now instead of
					// waiting on the full policy above.
					{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
					{
						key: "Permissions-Policy",
						value: "camera=(), microphone=(), geolocation=(), payment=()",
					},
				],
			},
		];
	},
	async redirects() {
		return [
			{
				source: "/signin",
				destination: "/sign-in",
				permanent: true,
			},
		];
	},
};

const withMDX = createMDX({});

export default withSentryConfig(withMDX(nextConfig), {
	org: "camic-health",
	project: "camic",

	// Source map upload auth token — a build-time secret, not set anywhere in
	// the repo. Unset in an environment (e.g. a contributor's local build)
	// just skips the upload; set it in Vercel's project env vars to get
	// readable production stack traces.
	authToken: process.env.SENTRY_AUTH_TOKEN,

	// Upload a wider set of client source files for better stack traces.
	widenClientFileUpload: true,

	// Proxies Sentry ingest through this app's own domain so ad-blockers
	// don't silently drop error/tracing requests.
	tunnelRoute: "/monitoring",

	// Suppress the plugin's build output outside CI.
	silent: !process.env.CI,

	// Tree-shaking is webpack-only; this app builds with Turbopack
	// (next.config.ts's own `turbopack` block above), so it's left out
	// rather than set to a no-op.
});
