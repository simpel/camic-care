import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";

export const metadata: Metadata = {
	title: "Page not found",
	// A 404 is not content, and a crawler that indexes one starts serving it
	// in results — so this is the one page in the app that asks not to be.
	robots: { index: false, follow: true },
};

/**
 * The 404 for every `notFound()` in the app — `app/areas/[slug]`,
 * `app/library/techniques/[slug]`, `app/library/articles/[slug]` — plus any
 * unmatched URL.
 *
 * Without this file those all fell through to Next's built-in 404, which is an
 * unstyled black-on-white `<h2>` rendered *inside* the root layout: this site's
 * header sitting above a page that looks like a different website. A missing
 * technique is a routine outcome here (a renamed slug, a stale link in an old
 * email), so it is worth looking deliberate.
 *
 * Deliberately not `src/components/error-state.tsx`, which the two error
 * boundaries share. That component carries the crisis hotlines, on the
 * reasoning that a total outage can leave someone with nowhere to go. A 404 is
 * not an outage — the app is working, the header above this is live, and every
 * route still resolves — so surfacing crisis lines here would be exactly the
 * over-reading of a mundane event that `@repo/ai/safety/hotlines`' framing rule
 * warns against.
 */
export default function NotFound() {
	return (
		<div className="mx-auto flex w-full max-w-xl flex-col items-start px-6 py-24">
			<div className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
				<p className="text-sm font-medium text-primary">Not found</p>

				<Heading as="h1" size="h2" className="mt-3">
					This page doesn&apos;t exist.
				</Heading>

				<p className="mt-4 text-base text-muted-foreground">
					The link may be out of date, or the page may have moved. Nothing is
					wrong with your account.
				</p>

				<div className="mt-8 flex flex-wrap items-center gap-3">
					<Button render={<Link href="/" />}>Go to the homepage</Button>
					<Button variant="outline" render={<Link href="/library/techniques" />}>
						Browse techniques
					</Button>
				</div>
			</div>
		</div>
	);
}
