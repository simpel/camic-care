/**
 * Renders the contact email address dynamically from process.env.EMAIL_FROM_ADDRESS
 * with fallback to "me@joelsanden.se".
 */
export function ContactEmail({ label }: { label?: string }) {
	const address = process.env.EMAIL_FROM_ADDRESS ?? "me@joelsanden.se";
	// No `underline` class: every page that renders this (/privacy, /tos,
	// /about) wraps its content in `prose`, which styles links already.
	return <a href={`mailto:${address}`}>{label ?? address}</a>;
}
