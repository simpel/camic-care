import { ImageResponse } from "next/og";
import { Symbol } from "@/src/components/symbol";

export const runtime = "nodejs";

const size = { width: 512, height: 512 };

export function GET() {
	return new ImageResponse(<Symbol width={size.width} height={size.height} />, size);
}
