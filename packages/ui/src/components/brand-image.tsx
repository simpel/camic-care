import { ReactNode } from "react";

// Same colors as app/globals.css's :root (light) theme — icons and social
// images are generated once at build time, not per-request/per-theme, so
// they intentionally always render on the light "normal" background rather
// than trying to track the visitor's color scheme.
export const BRAND_BACKGROUND = "#fdf8ec";
// Matches app/globals.css's :root (light) --foreground/--accent-foreground —
// the color Logo's wordmark actually renders as (it sets no color of its
// own, so it inherits the page's default text color).
export const BRAND_FOREGROUND = "#18181b";
export const BRAND_PRIMARY = "#e8432b";

// Decorative mark (the gradient square next to the wordmark). Used as the
// <BrandImage /> component and, via brandMarkStyle, in satori-rendered
// icons/social images, which can't apply Tailwind classes. Logo
// (components/logo.tsx) no longer uses this — it renders the full brand SVG
// (mark + wordmark) directly instead.
export function brandMarkStyle(size: number | string): React.CSSProperties {
	return {
		width: size,
		height: size,
		background: `linear-gradient(to bottom right, ${BRAND_PRIMARY}, ${BRAND_BACKGROUND})`,
	};
}

export function BrandImage(): ReactNode {
	return <span style={brandMarkStyle("100%")} />;
}

// Mirrors Logo's split — first word normal weight, rest thin (font-thin) —
// so satori-rendered wordmarks (which can't apply Tailwind classes) match.
export function wordmarkParts(text: string): { first: string; second: string } {
	const [first, ...rest] = text.split(" ");
	return { first: first ?? "", second: rest.join(" ") };
}

export function wordmarkTextStyle(fontSize: number): React.CSSProperties {
	return {
		display: "flex",
		color: BRAND_FOREGROUND,
		fontFamily: "Inter",
		fontSize,
		fontWeight: 400,
		whiteSpace: "nowrap",
	};
}
