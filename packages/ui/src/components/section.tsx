import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Heading } from "./heading";

/**
 * Page-level content block: a heading bar (title + optional right-aligned
 * action) followed by an optional intro line, then content. `Section.Heading`
 * and `Section.Action` are pulled out of `children` and rendered together in
 * the bar; `Section.Intro` is pulled out and rendered on its own line below
 * it — order in JSX doesn't matter, only which slot each child is. Anything
 * else passed as a child renders below as content; `Section.Content` is a
 * convenience wrapper for that (adds the standard padding/gap) but isn't
 * required — a bare child works too.
 */
function Section({ children, className, ...props }: React.ComponentProps<"section">) {
	const items = React.Children.toArray(children);
	const heading = items.find((child) => React.isValidElement(child) && child.type === SectionHeading);
	const action = items.find((child) => React.isValidElement(child) && child.type === SectionAction);
	const intro = items.find((child) => React.isValidElement(child) && child.type === SectionIntro);
	const rest = items.filter((child) => child !== heading && child !== action && child !== intro);

	return (
		<section data-slot="section" className={cn("flex flex-col my-12 gap-6", className)} {...props}>
			<div className="flex items-stretch justify-between">
				{heading}
				{action}
			</div>
			{intro}
			{rest}
		</section>
	);
}

function SectionHeading({ children, className }: { children: React.ReactNode; className?: string }) {
	return (
		<Heading data-slot="section-heading" as="h2" size="h3" className={className}>
			{children}
		</Heading>
	);
}

function SectionAction({ children, className }: { children: React.ReactNode; className?: string }) {
	return (
		<div
			data-slot="section-action"
			className={cn("flex items-center gap-6", className)}
		>
			{children}
		</div>
	);
}

function SectionIntro({ className, ...props }: React.ComponentProps<"p">) {
	// `max-w-prose` by default — a section intro is body copy, and an
	// uncapped one runs the full width of whatever container the section sits
	// in (up to `container-standard`'s 1280px on most pages).
	return (
		<p
			data-slot="section-intro"
			className={cn("max-w-prose text-sm text-muted-foreground", className)}
			{...props}
		/>
	);
}

function SectionContent({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div data-slot="section-content" className={cn("", className)} {...props} />
	);
}

Section.Heading = SectionHeading;
Section.Action = SectionAction;
Section.Intro = SectionIntro;
Section.Content = SectionContent;

export { Section, SectionHeading, SectionAction, SectionIntro, SectionContent };
