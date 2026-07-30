import { ImageResponse } from "next/og";
import { loadWordmarkFont, wordmarkImageStyle } from "../../src/components/brand-image";

export const runtime = "nodejs";

const size = { width: 512, height: 512 };

export async function GET() {
	const fontData = await loadWordmarkFont();

	return new ImageResponse(
		<div style={wordmarkImageStyle({ width: size.width, height: size.height, fontSize: 220 })}>
			T
		</div>,
		{
			...size,
			fonts: [{ name: "Mr Bedfort", data: fontData, style: "normal", weight: 400 }],
		}
	);
}
