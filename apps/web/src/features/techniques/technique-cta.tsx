import { StartSessionTrigger } from "./start-session-trigger";

/** The public technique page's call to action, floating over the write-up. */
export function TechniqueCta({
	techniqueSlug,
	loggedIn,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
}) {
	return (
		<div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
			<StartSessionTrigger
				techniqueSlug={techniqueSlug}
				loggedIn={loggedIn}
				label="Start a session"
				size="lg"
			/>
		</div>
	);
}
