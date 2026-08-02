import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { HeaderNav } from "../src/components/header-nav";
import { HomepageComposer } from "../src/features/homepage/homepage-composer";
import { APP_NAME } from "@/lib/app-name";

// The homepage's title matches the root layout's default exactly, so it's
// set as `absolute` here to skip the "%s | {APP_NAME}" template rather than
// doubling up the site name.
const HOME_TITLE = `${APP_NAME} — Guided therapeutic techniques, in conversation with Claude`;
const HOME_DESCRIPTION =
	"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond. Talk to Claude for free, or use the full app for AI insights, chat, and progress reports.";

export const metadata: Metadata = {
	...publicPageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" }),
	title: { absolute: HOME_TITLE },
};

// Composer-only startpage (#118): chat is the only primary surface here, per
// #95. The marketing content this page used to carry ("Two ways to use",
// the techniques grid, "Why it works", the learn-articles list) isn't lost —
// it lives at /pricing and /techniques as their own routes — just no longer
// duplicated on the landing page.
export default async function Home({
	searchParams,
}: {
	searchParams: Promise<{ technique?: string }>;
}) {
	const session = await auth.api.getSession({ headers: await headers() });
	const { technique: techniqueSlug } = await searchParams;

	return (
		<div className="flex min-h-screen flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/"><WordMark>{APP_NAME}</WordMark></Link>
					</PageHeader.Brand>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn={!!session} />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>
			</PageHeader>

			<HomepageComposer loggedIn={!!session} techniqueSlug={techniqueSlug} />

			<footer className="border-t border-foreground/20 px-4 py-12 text-center text-sm text-muted-foreground">
				<Link href="/pricing" className="underline">
					Pricing
				</Link>
				<span className="mx-2">&middot;</span>
				<Link href="/privacy" className="underline">
					Privacy
				</Link>
				<span className="mx-2">&middot;</span>
				Made with ♥ by{" "}
				<a href="mailto:me@joelsanden.se" className="underline">
					Joel Sandén
				</a>
			</footer>
		</div>
	);
}
