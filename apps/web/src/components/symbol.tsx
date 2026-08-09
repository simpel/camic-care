/* eslint-disable @next/next/no-img-element */
import fs from "node:fs";
import path from "node:path";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { APP_NAME } from "@/lib/app-name";

interface SymbolProps extends React.ComponentPropsWithoutRef<"img"> {
	size: number;
	variant?: "auto" | "light" | "dark";
}

function getSymbolSrc(filename: string): string {
	if (typeof window === "undefined") {
		try {
			const filePath = path.join(process.cwd(), "public", filename);
			if (fs.existsSync(filePath)) {
				const buffer = fs.readFileSync(filePath);
				return `data:image/png;base64,${buffer.toString("base64")}`;
			}
		} catch {
			// Fallback to absolute URL if filesystem read fails
		}
	}
	const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
	return `${appUrl}/${filename}`;
}

/**
 * Brand mark — two overlapping gradient blobs. Used standalone as the
 * favicon/app icons (via `next/og`'s `ImageResponse`, which can only render a
 * constrained subset of HTML/SVG — standard <img> tags must be used rather than
 * next/image client components) and inside `Logo` next to the wordmark.
 */
function Symbol({ size, style, className, variant = "auto", ...props }: SymbolProps) {
	const ratio = 435 / 441;
	const height = size;
	const width = Math.round(size * ratio);

	if (variant === "light") {
		return (
			<img
				src={getSymbolSrc("symbol.png")}
				alt={APP_NAME}
				width={width}
				height={height}
				className={className}
				style={{
					width,
					height,
					objectFit: "contain",
					...style,
				}}
				{...props}
			/>
		);
	}

	if (variant === "dark") {
		return (
			<img
				src={getSymbolSrc("symbol_dark.png")}
				alt={APP_NAME}
				width={width}
				height={height}
				className={className}
				style={{
					width,
					height,
					objectFit: "contain",
					...style,
				}}
				{...props}
			/>
		);
	}

	return (
		<>
			<img
				src="/symbol.png"
				alt={APP_NAME}
				width={width}
				height={height}
				className={cn("dark:hidden", className)}
				style={{
					width,
					height,
					objectFit: "contain",
					...style,
				}}
				{...props}
			/>
			<img
				src="/symbol_dark.png"
				alt={APP_NAME}
				width={width}
				height={height}
				className={cn("hidden dark:block", className)}
				style={{
					width,
					height,
					objectFit: "contain",
					...style,
				}}
				{...props}
			/>
		</>
	);
}

export { Symbol };

