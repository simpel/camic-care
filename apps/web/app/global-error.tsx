"use client";

import { useEffect, useState } from "react";
import * as Sentry from "@sentry/nextjs";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { inter } from "@/lib/fonts";
import { ErrorState } from "@/src/components/error-state";
import "./globals.css";

/**
 * The boundary for a root layout that couldn't render — and on this app that
 * is not a rare case. `app/layout.tsx` awaits `auth.api.getSession()` and
 * `getHeaderAccountData()` before it returns a single element, so any failure
 * reaching the database takes the layout down on *every* route at once. An
 * `app/error.tsx` renders inside the layout and therefore cannot help there;
 * only this file can, which is why it exists.
 *
 * It does two unrelated jobs, and both have to keep working:
 *
 * 1. **Report.** `Sentry.captureException` below is the client half of the
 *    monitoring added in #239. `instrumentation.ts`'s `onRequestError` already
 *    catches the server-side throw, so this is specifically for a React render
 *    error that never went through a request — don't drop it on the assumption
 *    the server hook covers everything.
 * 2. **Say something usable.** This file used to render `next/error`'s bare
 *    page, on the reasoning that replacing the root layout means it "can't use
 *    any of the app's own layout/styles". It can — it just has to bring them
 *    itself, which is what the `globals.css` import, `lib/fonts`, and the
 *    theme resolution below are. Nothing here needs a server, a session, or a
 *    query, which is the actual constraint.
 *
 * **This page renders on the client, not the server.** Worth knowing before
 * changing anything here: when the root layout throws during SSR, Next sends
 * its own minimal `__next_error__` shell with a 500, and this component only
 * appears once that shell's JS has hydrated and the boundary takes over. Two
 * consequences follow — a `<script>` tag rendered here would never execute
 * (React does not run scripts rendered from a Client Component on the
 * client), and the first paint is Next's blank shell rather than this page.
 *
 * `export const metadata` is also unavailable (a Client Component can't
 * declare it), so the tab title is the hoisted `<title>` below.
 */
export default function GlobalError({
	error,
}: {
	error: Error & { digest?: string };
}) {
	useEffect(() => {
		Sentry.captureException(error);
	}, [error]);

	/*
	 * `ThemeProvider` went down with the layout, so nothing else will put
	 * next-themes' `.dark` class on <html> and a dark-mode device would
	 * otherwise get a white page.
	 *
	 * Resolved from the same `localStorage` key next-themes writes ("theme" —
	 * its default, since `ThemeProvider` sets no `storageKey`), falling back to
	 * the OS preference, which is also this app's `defaultTheme="system"`.
	 *
	 * Read in a lazy initializer rather than an effect so the very first
	 * client render is already the right theme: per the note above this
	 * component mounts on the client, so this runs before anything paints. The
	 * effect afterwards is only a backstop for a future Next version that
	 * server-renders this boundary — there the initializer sees no `window`
	 * and the effect is what corrects it.
	 */
	const [isDark, setIsDark] = useState(resolveDarkPreference);
	useEffect(() => {
		setIsDark(resolveDarkPreference());
	}, []);

	return (
		<html
			lang="en"
			className={cn(inter.variable, "font-sans", isDark && "dark")}
			suppressHydrationWarning
		>
			<head>
				<title>Something went wrong — Camic Health</title>
			</head>
			<body className="bg-background font-sans text-foreground antialiased">
				<ErrorState
					digest={error.digest}
					standalone
					/*
					 * A full document request, not Next's `reset` and not
					 * `router.refresh()`. The error came from the root layout, so
					 * there is no healthy router tree above this to refresh — and
					 * `reset()` would only re-render the same failed payload. Re-
					 * requesting the document is the one thing that makes the server
					 * run the layout again, which is where the failure was.
					 */
					retry={() => {
						window.location.reload();
					}}
				/>
			</body>
		</html>
	);
}

/** `true` when this device should render dark. Safe to call during SSR. */
function resolveDarkPreference(): boolean {
	if (typeof window === "undefined") return false;
	try {
		const stored = window.localStorage.getItem("theme");
		if (stored === "dark") return true;
		if (stored === "light") return false;
		// Unset or "system" — defer to the OS, matching `defaultTheme="system"`.
		return window.matchMedia("(prefers-color-scheme: dark)").matches;
	} catch {
		// Storage can throw outright when cookies/site data are blocked. A
		// light-mode error page is a far better outcome than an error page that
		// itself throws, so swallow it.
		return false;
	}
}
