"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { ErrorState } from "@/src/components/error-state";

/**
 * Page-level boundary: something under the root layout threw, but the layout
 * itself rendered. The header and nav are intact above this, so it draws only
 * the body of the page — `app/global-error.tsx` is the one that handles a
 * layout that couldn't render at all.
 */
export default function Error({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	const router = useRouter();

	// Same reasoning as `global-error.tsx`'s capture (#239): a client-side
	// render error under this boundary never went through a request, so
	// `instrumentation.ts`'s `onRequestError` never sees it. A server-thrown
	// error reaches Sentry twice — once from that hook, once from here — which
	// its own deduplication is what handles; the alternative is a whole class
	// of client errors going unreported to avoid a duplicate.
	useEffect(() => {
		Sentry.captureException(error);
	}, [error]);

	return (
		<ErrorState
			digest={error.digest}
			/*
			 * `reset` alone is not enough, and quietly so. It only clears this
			 * boundary's own error state, so React re-renders the very same failed
			 * RSC payload and the error is back before the click finishes — a
			 * button that looks like it works and never does. `router.refresh()`
			 * is what refetches the segment from the server; `reset()` then lets
			 * the boundary render the result. Both, in that order.
			 *
			 * (Next 16.2 ships this pairing as `unstable_retry`. This is the same
			 * two calls on stable APIs, which is worth more here than the shorter
			 * spelling of an experimental one.)
			 */
			retry={() => {
				router.refresh();
				reset();
			}}
		/>
	);
}
