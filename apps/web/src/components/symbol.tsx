/* eslint-disable @next/next/no-img-element */
import { cn } from "@repo/ui/shadcn/lib/utils";
import { APP_NAME } from "@/lib/app-name";

interface SymbolProps extends React.ComponentPropsWithoutRef<"img"> {
	size: number;
	variant?: "auto" | "light" | "dark";
}

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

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
				src={`${appUrl}/symbol.png`}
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
				src={`${appUrl}/symbol_dark.png`}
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

