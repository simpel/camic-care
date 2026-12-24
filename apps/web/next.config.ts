import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
	pageExtensions: ["ts", "tsx", "md", "mdx"],
	// Self-contained server for the Docker image (see /Dockerfile). Vercel does
	// its own packaging, so it's left alone there.
	output: process.env.VERCEL ? undefined : "standalone",
	outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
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
	images: {
		// Hero images, stored in Postgres and served by app/hero-images. No query
		// strings: each distinct one would cost a fresh resize.
		localPatterns: [{ pathname: "/hero-images/**", search: "" }],
		// Images not yet moved by packages/db/scripts/import-blob-images.ts.
		// Remove once that has run in production.
		remotePatterns: [
			{
				protocol: "https",
				hostname: "**.public.blob.vercel-storage.com",
			},
		],
	},
	async redirects() {
		return [
			{
				source: "/signin",
				destination: "/sign-in",
				permanent: true,
			},
			// Every email's settings link, and the page unsubscribing lands on,
			// still use the path from before settings moved under /account.
			{
				source: "/profile/settings",
				destination: "/account/settings",
				permanent: true,
			},
			{
				source: "/profile/billing",
				destination: "/account/billing",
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
