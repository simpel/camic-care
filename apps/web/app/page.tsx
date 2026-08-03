import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { isNewVisitServer } from "@/lib/visit-session-server";
import { HomepageComposer } from "../src/features/homepage/homepage-composer";
import { HomepageFeatures } from "../src/features/homepage/homepage-features";
import { APP_NAME } from "@/lib/app-name";
import { Heart } from "lucide-react";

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

// Composer-only above the fold (#118): chat is the only primary surface in
// the first viewport, per #95. The detailed marketing content this page used
// to carry ("Two ways to use", the techniques grid, "Why it works", the
// learn-articles list) isn't duplicated here — it lives at /pricing and
// /techniques as their own routes — but a big-picture feature pass now sits
// below the fold, revealed on scroll rather than fighting the composer for
// attention on load.
//
// `/` is purely "start a new visit" — cards + composer, same for logged-in
// and logged-out visitors, never the live thread itself (that's `/you`).
// A logged-in visitor already mid-conversation (the idle-timer cookie from
// `@/lib/visit-session` hasn't lapsed) is bounced straight to `/you` before
// any of this renders — landing here mid-thread would just be a dead end
// back to a blank composer.
//
// Two sections: the composer pins to a full viewport (the site header is
// `fixed` with no flow space reserved, see site-header.tsx, and floats over
// the top of it rather than pushing it down — no top offset here, the
// header's own gradient fade is what keeps the composer readable underneath
// it); the content section below grows to fit its content, with the gradient
// blob animation spanning its full extent behind everything in it.
export default async function Home({
	searchParams,
}: {
	searchParams: Promise<{ technique?: string }>;
}) {
	const session = await auth.api.getSession({ headers: await headers() });
	if (session && !(await isNewVisitServer())) {
		redirect("/you");
	}
	const { technique: techniqueSlug } = await searchParams;

	return (
		<div className="flex flex-col">
			<section className="flex min-h-screen flex-col justify-center">
				<HomepageComposer loggedIn={Boolean(session)} techniqueSlug={techniqueSlug} />
			</section>

			{!session && (
				<section className="bg-accent">
					<HomepageFeatures />

					<footer className="mx-auto flex w-full container-standard flex-col gap-4 px-4 py-16 sm:flex-row sm:items-center sm:gap-16">
						<Link href="/pricing" className="underline">
							Pricing
						</Link>
						<Link href="/privacy" className="underline">
							Privacy
						</Link>
						<span className="inline-flex flex-wrap items-center gap-x-1.5">
							Made with <Heart className="size-4" /> by{" "}
							<a href="mailto:me@joelsanden.se" className="underline">
								Joel Sandén
							</a>
						</span>
					</footer>
				</section>
			)}
		</div>
	);
}
