import { HeartHandshake } from "lucide-react";

/**
 * Soft callout included at the bottom of every /learn article. These pages
 * describe insight features (theme extraction, mood trends, etc.) in
 * marketing-adjacent language, so it's important each one is explicit that
 * none of this is a clinical read on the reader.
 */
export function Disclaimer() {
	return (
		<div className="flex gap-4 border-2 border-border bg-secondary p-5 shadow-sm sm:p-6">
			<HeartHandshake
				className="mt-0.5 size-5 shrink-0 text-accent-foreground"
				aria-hidden
			/>
			<p className="text-sm leading-relaxed text-muted-foreground text-balance">
				This is reflection tooling, not clinical assessment or diagnosis.
				It&rsquo;s meant to help you notice patterns in your own words, not to
				tell you what&rsquo;s wrong. If you&rsquo;re struggling, please
				consider reaching out to a qualified mental health professional
				&mdash; or, if you&rsquo;re in crisis, a local emergency service or
				crisis line.
			</p>
		</div>
	);
}
