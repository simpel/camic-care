import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@repo/ui/shadcn/lib/utils";

// Visual scale is independent of the semantic tag — e.g. size="h1" on an
// as="h4" renders like a page title but stays an h4 in the outline.
const headingVariants = cva("font-light text-balance", {
	variants: {
		size: {
			h1: "text-7xl leading-24",
			h2: "text-5xl leading-16",
			h3: "text-2xl ",
			h4: "text-lg",
			h5: "text-base",
			h6: "text-sm ",
		},
	},
	defaultVariants: {
		size: "h2",
	},
});

type HeadingProps = React.ComponentProps<"h1"> &
	VariantProps<typeof headingVariants> & {
		as?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
	};

// Centralizes heading typography in one spot; font-family comes for free
// from the global h1-h6 rule in globals.css.
function Heading({ as: Tag = "h2", size, className, ...props }: HeadingProps) {
	return (
		<Tag data-slot="heading" className={cn(headingVariants({ size }), className)} {...props} />
	);
}

export { Heading, headingVariants };
