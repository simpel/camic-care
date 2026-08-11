import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { AnchorHTMLAttributes } from "react";
import { TechniqueLink } from "./src/features/articles/technique-link";

// Maps MDX-rendered markdown elements to design-system-consistent components.
// Used by every apps/web/app/library/articles/**/page.mdx article via Next's
// MDX provider convention (this file must live at the app/src root).
export function useMDXComponents(components: MDXComponents): MDXComponents {
	return {
		h1: ({ className, ...props }) => (
			<h1
				className={`text-4xl font-semibold text-balance sm:text-5xl ${className ?? ""}`}
				{...props}
			/>
		),
		h2: ({ className, ...props }) => (
			<h2
				className={`mt-4 text-2xl font-semibold text-balance ${className ?? ""}`}
				{...props}
			/>
		),
		h3: ({ className, ...props }) => (
			<h3
				className={`mt-2 text-xl font-semibold text-balance ${className ?? ""}`}
				{...props}
			/>
		),
		p: ({ className, ...props }) => (
			<p
				className={`text-lg leading-relaxed text-muted-foreground text-balance ${className ?? ""}`}
				{...props}
			/>
		),
		a: ({
			className,
			href,
			children,
			...props
		}: AnchorHTMLAttributes<HTMLAnchorElement>) => {
			const linkClassName = `font-medium text-accent-foreground underline decoration-2 underline-offset-2 hover:text-accent ${className ?? ""}`;
			// Inline links to a technique get a hover/preview card with a
			// one-line description and a "Try in a session" button.
			if (href?.startsWith("/library/techniques/")) {
				return (
					<TechniqueLink href={href} className={linkClassName}>
						{children}
					</TechniqueLink>
				);
			}
			if (href?.startsWith("/")) {
				return (
					<Link href={href} className={linkClassName} {...props}>
						{children}
					</Link>
				);
			}
			return (
				<a
					href={href}
					className={linkClassName}
					target={href?.startsWith("http") ? "_blank" : undefined}
					rel={href?.startsWith("http") ? "noreferrer" : undefined}
					{...props}
				>
					{children}
				</a>
			);
		},
		ul: ({ className, ...props }) => (
			<ul
				className={`flex list-disc flex-col gap-2 pl-6 text-lg leading-relaxed text-muted-foreground ${className ?? ""}`}
				{...props}
			/>
		),
		ol: ({ className, ...props }) => (
			<ol
				className={`flex list-decimal flex-col gap-2 pl-6 text-lg leading-relaxed text-muted-foreground ${className ?? ""}`}
				{...props}
			/>
		),
		li: ({ className, ...props }) => (
			<li className={`marker:text-accent ${className ?? ""}`} {...props} />
		),
		strong: ({ className, ...props }) => (
			<strong
				className={`font-semibold text-foreground ${className ?? ""}`}
				{...props}
			/>
		),
		blockquote: ({ className, ...props }) => (
			<blockquote
				className={`border-l-2 border-accent pl-4 text-lg italic text-muted-foreground ${className ?? ""}`}
				{...props}
			/>
		),
		hr: ({ className, ...props }) => (
			<hr
				className={`border-t-2 border-border ${className ?? ""}`}
				{...props}
			/>
		),
		code: ({ className, ...props }) => (
			<code
				className={`border border-border bg-secondary px-1.5 py-0.5 font-mono text-sm ${className ?? ""}`}
				{...props}
			/>
		),
		...components,
	};
}
