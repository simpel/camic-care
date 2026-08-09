/**
 * Renders the contact email address dynamically from process.env.EMAIL_FROM_ADDRESS
 * with fallback to "me@joelsanden.se".
 */
export function ContactEmail({ label }: { label?: string }) {
	const address = process.env.EMAIL_FROM_ADDRESS ?? "me@joelsanden.se";
	return (
		<a href={`mailto:${address}`} className="underline">
			{label ?? address}
		</a>
	);
}
