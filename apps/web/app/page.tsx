import { headers } from "next/headers";
import type { Metadata } from "next";

import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { HomepageComposer } from "@/src/features/homepage/homepage-composer";
import { HomepageFeatures } from "@/src/features/homepage/homepage-features";
import { SiteFooter } from "@/src/components/site-footer";
import { APP_NAME } from "@/lib/app-name";

// The homepage's title matches the root layout's default exactly, so it's
// set as `absolute` here to skip the "%s | {APP_NAME}" template rather than
// doubling up the site name.
const HOME_TITLE = `${APP_NAME} — Guided therapeutic techniques & AI-driven follow-up`;
const HOME_DESCRIPTION =
	"Evidence-based therapeutic techniques from CBT, ACT, DBT and beyond — guided step-by-step, with AI woven through follow-up, insights, and progress tracking.";

export const metadata: Metadata = {
	...publicPageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" }),
	title: { absolute: HOME_TITLE },
};

// Composer-only above the fold (#118): chat is the only primary surface in
// the first viewport, per #95. The detailed marketing content this page used
// to carry ("Two ways to use", the techniques grid, "Why it works", the
// learn-articles list) isn't duplicated here — it lives at /techniques as
// its own route — but a big-picture feature pass now sits
// below the fold, revealed on scroll rather than fighting the composer for
// attention on load.
//
// `/` is purely "start a new visit" — cards + composer, same for logged-in
// and logged-out visitors, never the live thread itself (that's `/you`).
// Deliberately no longer auto-redirects a mid-conversation visitor to `/you`
// — landing on `/` is always a choice to start fresh now, not a dead end.
//
// Two sections: the composer pins to a full *small* viewport — `svh`, not
// `vh`/`screen`: on mobile Safari `100vh` is the large viewport (the one you
// get with the toolbars collapsed), so a `100vh` section centred its content
// against a box taller than what's actually on screen and pushed the composer
// under the browser's bottom bar. `svh` is the toolbars-shown height, so the
// composer always lands above the UI (the site header is
// `fixed` with no flow space reserved, see site-header.tsx, and floats over
// the top of it rather than pushing it down — no top offset here, the
// header's own gradient fade is what keeps the composer readable underneath
// it); the content section below grows to fit its content, with the gradient
// blob animation spanning its full extent behind everything in it.
export default async function Home() {
	const session = await auth.api.getSession({ headers: await headers() });

	return (
		<div className="flex flex-col">
			<section className="flex min-h-svh flex-col justify-center">
				<HomepageComposer loggedIn={Boolean(session)} />
			</section>

			{!session && (
				<section className="border-t border-border/40 bg-muted/30">
					<HomepageFeatures />
					<SiteFooter className="mt-0 border-t-0 px-4" />
				</section>
			)}
		</div>
	);
}
