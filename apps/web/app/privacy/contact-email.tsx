import { CONTACT_EMAIL } from "@/lib/contact-email";

export function ContactEmail({ label }: { label?: string }) {
	// No `underline` class: every page that renders this (/privacy, /tos,
	// /about) wraps its content in `prose`, which styles links already.
	return <a href={`mailto:${CONTACT_EMAIL}`}>{label ?? CONTACT_EMAIL}</a>;
}
