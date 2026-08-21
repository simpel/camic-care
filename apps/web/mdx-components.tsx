import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { AnchorHTMLAttributes } from "react";
import { TechniqueLink } from "./src/features/articles/technique-link";

// Used by every apps/web/app/library/articles/**/page.mdx article via Next's
// MDX provider convention (this file must live at the app/src root).
//
// Element styling is NOT mapped here — `app/library/articles/layout.tsx`
// wraps every article in `@tailwindcss/typography`'s `prose`, and
// `app/globals.css` points the plugin's `--tw-prose-*` custom properties at
// the design tokens. This file used to carry a hand-rolled class for each of
// h1/h2/h3/p/ul/ol/li/strong/blockquote/hr/code, which drifted from
// `area-markdown.tsx`'s parallel map of the same elements and from the
// `Heading` scale; there is one typographic source of truth now.
//
// What's left is the one element whose behavior — not appearance — differs
// from plain HTML: `a`, which routes internal links through `next/link` and
// upgrades a technique link into a hover-preview card.
export function useMDXComponents(components: MDXComponents): MDXComponents {
	return {
		a: ({
			href,
			children,
			...props
		}: AnchorHTMLAttributes<HTMLAnchorElement>) => {
			// Inline links to a technique get a hover/preview card with a
			// one-line description and a "Try in a session" button.
			if (href?.startsWith("/library/techniques/")) {
				return <TechniqueLink href={href}>{children}</TechniqueLink>;
			}
			if (href?.startsWith("/")) {
				return (
					<Link href={href} {...props}>
						{children}
					</Link>
				);
			}
			return (
				<a
					href={href}
					target={href?.startsWith("http") ? "_blank" : undefined}
					rel={href?.startsWith("http") ? "noreferrer" : undefined}
					{...props}
				>
					{children}
				</a>
			);
		},
		...components,
	};
}
