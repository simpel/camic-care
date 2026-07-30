import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Heading } from "@repo/ui/components/heading";
import { GradientBlob } from "@repo/ui/components/gradient-blob";

function PageHeader({ className, children, ...props }: React.ComponentProps<"header">) {
	return (
		<header
			data-slot="page-header"
			className={cn(
				"relative flex flex-col overflow-hidden border-accent-foreground/20 border-b bg-accent text-accent-foreground",
				className
			)}
			{...props}
		>
			<GradientBlob />
			<div data-slot="page-header-content-wrapper" className="relative flex flex-col">
				{children}
			</div>
		</header>
	);
}

function PageHeaderBreadcrumb({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	const items = React.Children.toArray(children);
	const brand = items.filter(
		(item) => React.isValidElement(item) && item.type === PageHeaderBrand
	);
	const actions = items.filter(
		(item) => React.isValidElement(item) && item.type === PageHeaderBreadcrumbActions
	);
	// Whatever's left is the breadcrumb trail — shown between the brand and the
	// actions, and hidden on mobile where there's no room.
	const middle = items.filter(
		(item) =>
			!(
				React.isValidElement(item) &&
				(item.type === PageHeaderBrand || item.type === PageHeaderBreadcrumbActions)
			)
	);

	return (
		<div
			data-slot="page-header-breadcrumb"
			className={cn(
				"mx-auto flex w-full max-w-7xl items-stretch justify-between",
				className
			)}
			{...props}
		>
			<div className="inline-flex items-stretch">
				{brand}
				{middle.length > 0 && (
					<div className="hidden w-fit items-center border-r border-accent-foreground/20 p-6 sm:inline-flex">
						{middle}
					</div>
				)}
			</div>
			{actions}
		</div>
	);
}

// Left-most cell of the breadcrumb row — the word mark / brand. Carries a
// right border so it divides from the breadcrumb trail beside it.
function PageHeaderBrand({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-header-brand"
			className={cn(
				"inline-flex h-full items-center border-r border-accent-foreground/20 p-6",
				className
			)}
			{...props}
		/>
	);
}

function PageHeaderBreadcrumbActions({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-header-breadcrumb-actions"
			className={cn("inline-flex h-full w-fit items-stretch", className)}
			{...props}
		/>
	);
}

// A single bordered cell inside BreadcrumbActions. Each cell carries its own
// left border, so laying two side by side (e.g. a logout action next to the
// word mark) renders the same divider style used elsewhere in the header.
function PageHeaderBreadcrumbAction({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-header-breadcrumb-action"
			className={cn(
				"inline-flex h-full items-center border-l border-accent-foreground/20 p-6",
				className
			)}
			{...props}
		/>
	);
}

function PageHeaderBody({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-header-body"
			className={className}
			{...props}
		>
			<div className="h-px w-full bg-accent-foreground/20" />
			<div
				data-slot="page-header-content"
				className={cn(
					"mx-auto grid w-full max-w-7xl grid-cols-1 gap-y-4 has-[[data-slot=page-header-aside]]:sm:grid-cols-2"
				)}
			>
				{props.children}
			</div>
		</div>
	);
}

function PageHeaderMain({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-header-main"
			className={cn(
				"relative flex max-w-2xl flex-col items-start gap-y-4 p-6 border-accent-foreground/20 border-r",
				className
			)}
			{...props}
		>
			{children}

		</div>
	);
}

function PageHeaderAside({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	if (React.Children.count(children) === 0) {
		return null;
	}

	return (
		<div
			data-slot="page-header-aside"
			className={cn(
				"hidden h-full flex-col justify-center p-6 sm:flex",
				className
			)}
			{...props}
		>
			{children}
		</div>
	);
}

function PageHeaderEyebrow({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="page-header-eyebrow"
			className={cn(
				"font-heading text-lg font-normal text-accent-foreground/80",
				className
			)}
			{...props}
		/>
	);
}

function PageHeaderTitle({
	as = "h1",
	size = "h2",
	className,
	...props
}: React.ComponentProps<typeof Heading>) {
	return (
		<Heading
			as={as}
			size={size}
			data-slot="page-header-title"
			className={className}
			{...props}
		/>
	);
}

function PageHeaderDescription({
	className,
	...props
}: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="page-header-description"
			className={cn(
				"max-w-xl text-xl text-accent-foreground/80 text-balance",
				className
			)}
			{...props}
		/>
	);
}

function PageHeaderMeta({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-header-meta"
			className={cn(
				"flex items-center border-2 border-accent-foreground/30 bg-accent-foreground/10 text-sm font-medium",
				className
			)}
			{...props}
		/>
	);
}

PageHeader.Breadcrumb = PageHeaderBreadcrumb;
PageHeader.Brand = PageHeaderBrand;
PageHeader.BreadcrumbActions = PageHeaderBreadcrumbActions;
PageHeader.BreadcrumbAction = PageHeaderBreadcrumbAction;
PageHeader.Body = PageHeaderBody;
PageHeader.Main = PageHeaderMain;
PageHeader.Aside = PageHeaderAside;
PageHeader.Eyebrow = PageHeaderEyebrow;
PageHeader.Title = PageHeaderTitle;
PageHeader.Description = PageHeaderDescription;
PageHeader.Meta = PageHeaderMeta;

export {
	PageHeader,
	PageHeaderBreadcrumb,
	PageHeaderBrand,
	PageHeaderBreadcrumbActions,
	PageHeaderBreadcrumbAction,
	PageHeaderBody,
	PageHeaderMain,
	PageHeaderAside,
	PageHeaderEyebrow,
	PageHeaderTitle,
	PageHeaderDescription,
	PageHeaderMeta,
};
