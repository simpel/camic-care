import { ImageResponse } from "next/og";
import { Symbol } from "@/src/components/symbol";

export const runtime = "nodejs";

const size = { width: 32, height: 32 };

export function GET() {
	return new ImageResponse(<Symbol size={size.width} variant="light" />, size);
}
