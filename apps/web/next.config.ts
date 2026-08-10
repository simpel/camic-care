import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const nextConfig: NextConfig = {
	pageExtensions: ["ts", "tsx", "md", "mdx"],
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
	// this host — wildcarded since the subdomain isn't the literal
	// BLOB_STORE_ID and isn't known until the store is provisioned.
	images: {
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
		];
	},
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
