import { ImageResponse } from "next/og";
import { BRAND_BACKGROUND, wordmarkParts, wordmarkTextStyle } from "@repo/ui/components/brand-image";
import { loadWordmarkFont } from "@/src/components/brand-image";
import { Symbol } from "@/src/components/symbol";
import { APP_NAME } from "@/lib/app-name";

export const runtime = "nodejs";
export const alt = APP_NAME;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
	const { first, second } = wordmarkParts(APP_NAME);
	const fonts = await loadWordmarkFont(APP_NAME, [400, 100]);

	return new ImageResponse(
		(
			<div
				style={{
					width: size.width,
					height: size.height,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					backgroundColor: BRAND_BACKGROUND,
				}}
			>
				<Symbol size={110} variant="light" />
				<div style={{ ...wordmarkTextStyle(140), marginLeft: 32 }}>
					{first}
					{second && <span style={{ fontWeight: 100 }}>{second}</span>}
				</div>
			</div>
		),
		{
			...size,
			fonts: fonts.map(({ weight, data }) => ({
				name: "Inter",
				data,
				style: "normal" as const,
				weight: weight as 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900,
			})),
		}
	);
}
