import { ImageResponse } from "next/og";
import { Symbol } from "@/src/components/symbol";

export const runtime = "nodejs";
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
	return new ImageResponse(<Symbol width={size.width} height={size.height} />, size);
}
