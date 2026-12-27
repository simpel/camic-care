import { Shimmer } from "@repo/ui/components/shimmer";

/** Shown at once on the way here, so the previous page doesn't look stuck. */
export default function YouLoading() {
	return (
		<div className="mx-auto flex h-svh w-full items-center justify-center" role="status">
			<Shimmer as="span" className="text-sm">
				Opening your chat…
			</Shimmer>
		</div>
	);
}
