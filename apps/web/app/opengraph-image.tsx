import { ImageResponse } from "next/og";
import { loadWordmarkFont, wordmarkImageStyle } from "../src/components/brand-image";
import { APP_NAME } from "@/lib/app-name";

export const runtime = "nodejs";
export const alt = APP_NAME;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
	const fontData = await loadWordmarkFont();

	return new ImageResponse(
		(
			<div style={wordmarkImageStyle({ width: size.width, height: size.height, fontSize: 220 })}>
				{APP_NAME}
			</div>
		),
		{
			...size,
			fonts: [{ name: "Mr Bedfort", data: fontData, style: "normal", weight: 400 }],
		}
	);
}
