import * as React from "react";
import Image, { ImageProps } from "next/image";
import { APP_NAME } from "@/lib/app-name";


/**
 * Brand mark — two overlapping gradient blobs. Used standalone as the
 * favicon/app icons (via `next/og`'s `ImageResponse`, which can only render a
 * constrained subset of SVG — no `<filter>`/`feGaussianBlur`, so the soft
 * edge from the original design file is omitted here) and inside `Logo` next
 * to the wordmark.
 */
function Symbol({ size, ...props }: Omit<ImageProps, "alt" | "src"> & { size: number }) {

	const ratio = 435 / 441
	const height = size;
	const width = size * ratio

	return (
		<Image {...props} src={"/symbol.png"} alt={APP_NAME} width={width} height={height} />
	);
}

export { Symbol };
