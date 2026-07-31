import { APP_NAME } from "@/lib/app-name";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { HeaderNav } from "../../src/components/header-nav";

// Applies to every /learn page (the index and each article) unless a page
// overrides a field with its own `export const metadata`.
export const metadata: Metadata = {
	...publicPageMetadata({
		title: "Learn",
		description:
			"How Camic Health's insight features work, in plain language — what they read, how they're computed, and what they can't tell you.",
		path: "/learn",
	}),
	title: {
		template: "%s | Camic Health",
		default: "Learn | Camic Health",
	},
};

export default async function LearnLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const session = await auth.api.getSession({ headers: await headers() });
	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/"><WordMark>{APP_NAME}</WordMark></Link>
					</PageHeader.Brand>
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
								<BreadcrumbLink
									render={<Link href="/learn" />}
									className="text-accent-foreground hover:underline"
								>
									Learn
								</BreadcrumbLink>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn={!!session} />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>
			</PageHeader>

			<main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-16">
				{children}
			</main>
		</div>
	);
}
