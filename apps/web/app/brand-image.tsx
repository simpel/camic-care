import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Same colors as app/globals.css's :root (light) theme — icons and social
// images are generated once at build time, not per-request/per-theme, so
// they intentionally always render on the light "normal" background rather
// than trying to track the visitor's color scheme.
export const BRAND_BACKGROUND = "#fdf8ec";
export const BRAND_FOREGROUND = "#16323d";

let wordmarkFontData: Buffer | undefined;

// The wordmark font (Mr Bedfort, via next/font/google in app/layout.tsx)
// isn't available as raw bytes through next/font — ImageResponse needs the
// actual font file, so a copy is vendored here for icon/OG generation.
export async function loadWordmarkFont() {
	wordmarkFontData ??= await readFile(join(process.cwd(), "app/fonts/mr-bedfort.ttf"));
	return wordmarkFontData;
}

export function wordmarkImageStyle({
	width,
	height,
	fontSize,
}: {
	width: number;
	height: number;
	fontSize: number;
}): React.CSSProperties {
	return {
		width,
		height,
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: BRAND_BACKGROUND,
		color: BRAND_FOREGROUND,
		fontFamily: "Mr Bedfort",
		fontSize,
		fontWeight: 400,
	};
}
