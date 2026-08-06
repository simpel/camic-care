import { ImageResponse } from "next/og";
import { Symbol } from "@/src/components/symbol";

export const runtime = "nodejs";

const size = { width: 192, height: 192 };

export function GET() {
	return new ImageResponse(<Symbol width={size.width} height={size.height} />, size);
}
