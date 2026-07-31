import { PaidLock } from "../paid-lock";

/**
 * Free-plan placeholder for one of the three insight cards. A thin wrapper
 * over PaidLock (../paid-lock) so every locked surface in the app — the two
 * on the /you dashboard and the three here — shares one presentation:
 * invented preview content behind a gradient, a lock, one sentence, one CTA.
 * This used to hand-roll its own overlay, which carried the same
 * clipped-content bug PaidLock's layering exists to prevent.
 *
 * Still a plain server component: rendering the locked state never touches
 * the insights engine or an LLM for a free user.
 */
export function LockedInsightCard({
	title,
	description,
	preview,
	returnPath,
}: {
	title: string;
	description: string;
	preview: React.ReactNode;
	returnPath: string;
}) {
	return (
		<PaidLock
			eyebrow="Insight"
			title={title}
			message={description}
			preview={preview}
			returnPath={returnPath}
		/>
	);
}
