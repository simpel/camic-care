import { Symbol } from "@/src/components/symbol";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
	return new ImageResponse(<Symbol width={size.width} height={size.height} />, size);
}
