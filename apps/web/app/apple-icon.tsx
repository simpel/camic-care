import { ImageResponse } from "next/og";
import { loadWordmarkFont, wordmarkImageStyle } from "../src/components/brand-image";

export const runtime = "nodejs";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
	const fontData = await loadWordmarkFont();

	return new ImageResponse(
		<div style={wordmarkImageStyle({ width: size.width, height: size.height, fontSize: 77 })}>
			T
		</div>,
		{
			...size,
			fonts: [{ name: "Mr Bedfort", data: fontData, style: "normal", weight: 400 }],
		}
	);
}
