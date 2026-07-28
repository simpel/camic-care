import { ImageResponse } from "next/og";
import { loadWordmarkFont, wordmarkImageStyle } from "./brand-image";

export const runtime = "nodejs";
export const alt = "Atarasia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
	const fontData = await loadWordmarkFont();

	return new ImageResponse(
		(
			<div style={wordmarkImageStyle({ width: size.width, height: size.height, fontSize: 220 })}>
				Atarasia
			</div>
		),
		{
			...size,
			fonts: [{ name: "Mr Bedfort", data: fontData, style: "normal", weight: 400 }],
		}
	);
}
