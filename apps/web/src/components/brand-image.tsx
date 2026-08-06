const wordmarkFontCache = new Map<string, { weight: number; data: Buffer }[]>();

// ImageResponse (satori) can't use next/font/google's Inter — next/font never
// exposes raw font bytes, only a CSS variable for the real DOM. This fetches
// the font from Google Fonts at request time instead, the documented
// workaround for using a Google Font in an OG/Twitter image. Satori's font
// parser (opentype.js) can't read WOFF2 (brotli), but it can read WOFF1 —
// Google only serves WOFF2 to UAs it recognizes as supporting it, and it
// stopped serving raw TTF years ago, so spoofing Firefox 4 (predates WOFF2,
// added in FF39) is what still gets a plain `format('woff')` response.
const GOOGLE_FONTS_WOFF1_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.6; rv:2.0.1) Gecko/20100101 Firefox/4.0.1";

export async function loadWordmarkFont(text: string, weights: number[]) {
	const cacheKey = `${text}:${weights.join(",")}`;
	const cached = wordmarkFontCache.get(cacheKey);
	if (cached) return cached;

	const css = await fetch(
		`https://fonts.googleapis.com/css2?family=Inter:wght@${weights.join(";")}&text=${encodeURIComponent(text)}`,
		{ headers: { "User-Agent": GOOGLE_FONTS_WOFF1_USER_AGENT } }
	).then((res) => res.text());

	const fonts = await Promise.all(
		[...css.matchAll(/@font-face\s*{([^}]+)}/g)].map(async (block) => {
			const rule = block[1] ?? "";
			const weight = Number(rule.match(/font-weight:\s*(\d+)/)?.[1]);
			const fontUrl =
				rule.match(/url\(([^)]+)\)\s*format\(\s*['"]?truetype['"]?\s*\)/)?.[1] ??
				rule.match(/url\(([^)]+)\)\s*format\(\s*['"]?woff['"]?\s*\)/)?.[1];
			if (!weight || !fontUrl) {
				throw new Error(`Failed to resolve a WOFF/TTF Inter font from Google Fonts CSS: ${rule.slice(0, 300)}`);
			}
			const arrayBuffer = await fetch(fontUrl).then((res) => res.arrayBuffer());
			return { weight, data: Buffer.from(new Uint8Array(arrayBuffer)) };
		})
	);

	wordmarkFontCache.set(cacheKey, fonts);
	return fonts;
}
