"use client";

import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";
import { HOTLINES } from "@repo/ai/safety/hotlines";
import { AppName } from "./app-name";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * The one place a crashed *page* becomes a sentence — the route-level sibling
 * of `features/chat/chat-errors.ts`, and it inherits that module's two rules:
 *
 * 1. **Copy comes from here, never from the error.** `error.message` on a
 *    server-thrown exception is the raw server string, and in production that
 *    is a stack frame, a Prisma invocation, a connection string, an internal
 *    hostname. None of it is shown. The only thing off the error object that
 *    reaches the screen is `digest` — an opaque hash Next generates precisely
 *    so a user can quote a failure without anyone learning how it broke.
 * 2. **The message names a next step, and the button is that step.** A "Try
 *    again" that cannot work is worse than no button at all, which is why
 *    `retry` is a prop rather than an assumption — see the note on it below.
 *
 * Rendered by both `app/error.tsx` (inside the layout, header intact) and
 * `app/global-error.tsx` (the layout itself threw, so it stands alone). The
 * `standalone` prop is the only difference between those two pictures.
 */

/**
 * Why the crisis lines are on an error page at all.
 *
 * This app is therapy support. The failure mode that motivated this page was
 * a total outage — every route 500ing, sign-in included — and someone who
 * opened this app in a difficult moment and got a stack trace has been left
 * with nothing. So the one thing a static page can still do, it does.
 *
 * Framing follows `@repo/ai/safety/hotlines`' own standing rule: supportive
 * resource surfacing, never clinical — offering help, not asserting anyone is
 * in crisis. Hence the conditional lead-in and the deliberately quiet
 * styling: present for whoever needs it, unalarming to whoever doesn't. This
 * mirrors the over-trigger bias `safety/crisis-compliance.ts` already takes
 * on purpose — when unsure, show the safety net rather than skip it.
 */
const SUPPORT_LEAD_IN = "If you're going through something difficult, support is here any time:";

type ErrorStateProps = {
	/**
	 * Next's opaque error hash. Safe to render — it identifies the failure in
	 * the logs without describing it — and it's the only thing a user can give
	 * support that makes a single 500 findable among thousands.
	 */
	digest?: string;
	/**
	 * What "Try again" does, or `undefined` when nothing it could do would
	 * help. Omitting it drops the button rather than rendering one that no-ops.
	 *
	 * Both callers pass something deliberate here, and neither passes Next's
	 * `reset`: on a server-thrown error `reset()` only clears the boundary's
	 * own state, so React re-renders the same failed payload and the error
	 * returns instantly. See each caller for what it passes instead.
	 */
	retry?: () => void;
	/**
	 * `true` when the root layout is gone, so this component owns the whole
	 * viewport and has to name the site itself — there is no header above it.
	 * `false` when it renders inside the layout, which already supplies one.
	 */
	standalone?: boolean;
};

function ErrorState({ digest, retry, standalone = false }: ErrorStateProps) {
	return (
		<div
			className={cn(
				"mx-auto flex w-full max-w-xl flex-col items-start px-6",
				// Standalone owns the viewport and centers in it; inside the
				// layout the header is already holding the top of the page.
				standalone ? "min-h-svh justify-center py-16" : "py-24",
			)}
		>
			<div className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
				{/* Only the wordmark, and only when standalone — the header is gone in
				    that case, so without this the page never says where the user is.
				    `Logo` would be the obvious choice and is not usable here: its
				    `Symbol` inlines the PNG via `node:fs`, which makes it a Server
				    Component, and this file is necessarily a Client one. `AppName` is
				    pure and renders the same wordmark. */}
				{standalone && <AppName className="mb-10 text-lg" />}

				<p className="text-sm font-medium text-primary">Something went wrong</p>

				<Heading as="h1" size="h2" className="mt-3">
					This page didn&apos;t load.
				</Heading>

				{/* Deliberately says nothing about the cause. The user's move is the
				    same whether this was a dropped query, a bad deploy, or a
				    database that stopped answering — and only one of those is
				    theirs to know. */}
				<p className="mt-4 text-base text-muted-foreground">
					The problem is on our end, not yours. Nothing you saved has been lost.
				</p>

				<div className="mt-8 flex flex-wrap items-center gap-3">
					{retry && (
						<Button type="button" onClick={retry}>
							Try again
						</Button>
					)}
					{/* An anchor, not a `<Link>`, on purpose. `standalone` is the case
					    where the root layout threw, which makes `<Link>` both unusable
					    (no healthy router tree above this) and wrong (a soft navigation
					    re-renders the layout that just failed and lands straight back
					    here). A plain document request re-runs the layout on the server,
					    which is the only thing that can actually clear it — so the lint
					    rule below is suppressed for a recovery path, not for a missed
					    optimization. */}
					{standalone ? (
						<Button
							variant="outline"
							// eslint-disable-next-line @next/next/no-html-link-for-pages
							render={<a href="/" />}
						>
							Go to the homepage
						</Button>
					) : (
						<Button variant="outline" render={<Link href="/" />}>
							Go to the homepage
						</Button>
					)}
				</div>

				<div className="mt-12 border-t-2 border-border pt-6">
					<p className="text-sm text-muted-foreground">{SUPPORT_LEAD_IN}</p>
					<ul className="mt-3 space-y-1.5">
						{HOTLINES.map((hotline) => (
							<li key={hotline.region} className="text-sm text-muted-foreground">
								<span className="font-medium text-foreground">{hotline.name}</span>
								{" — "}
								{hotline.contact}
								<span className="text-muted-foreground/70"> ({hotline.where})</span>
							</li>
						))}
					</ul>
				</div>

				{digest && (
					<p className="mt-8 font-mono text-xs text-muted-foreground/70">
						Reference: {digest}
					</p>
				)}
			</div>
		</div>
	);
}

export { ErrorState, type ErrorStateProps };
