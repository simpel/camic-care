import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { Heading } from "@repo/ui/components/heading";
import { publicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = publicPageMetadata({
	title: "Library",
	description:
		"Everything to read, browse, or practice: guides on what you're going through, the full technique catalog, and interactive exercises.",
	path: "/library",
});

const SECTIONS = [
	{
		href: "/library/articles",
		title: "Articles",
		description: "Practical guides & mental health explainers.",
	},
	{
		href: "/library/techniques",
		title: "Techniques",
		description: "Evidence-based therapeutic methods, browsable by area.",
	},
	{
		href: "/library/exercises",
		title: "Exercises",
		description: "Interactive tools to practice in the moment.",
	},
] as const;

export default function LibraryPage() {
	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink
								render={<Link href="/" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Home
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbPage className="text-accent-foreground">Library</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<div className="mx-auto flex w-full container-standard flex-col gap-16 px-4 pt-24 pb-16">
				<div className="flex flex-col gap-4">
					<Heading as="h1" size="h1">
						Library
					</Heading>
					<p className="max-w-prose text-lg text-muted-foreground text-balance">
						Everything to read, browse, or practice: guides on what you&rsquo;re
						going through, the full technique catalog, and interactive
						exercises.
					</p>
				</div>

				<div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-3">
					{SECTIONS.map(({ href, title, description }) => (
						<Link
							key={href}
							href={href}
							className="group flex flex-col gap-2 rounded-[min(var(--radius-2xl),16px)] border border-border p-6 hover:bg-accent/20"
						>
							<div className="flex items-center justify-between gap-2">
								<h2 className="text-xl font-medium text-foreground underline-offset-4 group-hover:underline">
									{title}
								</h2>
								<ArrowRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
							</div>
							<p className="text-sm text-muted-foreground text-balance">{description}</p>
						</Link>
					))}
				</div>
			</div>
		</div>
	);
}
