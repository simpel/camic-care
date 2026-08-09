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
import { HeaderNav } from "../header-nav";

export const metadata: Metadata = publicPageMetadata({
	title: "Terms of Service",
	description:
		"Terms of Service for Therapy — usage conditions, plan billing, reflection tooling disclaimers, and user responsibilities.",
	path: "/tos",
});

export default async function TosLayout({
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
						<Link href="/"><WordMark>Therapy</WordMark></Link>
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
									render={<Link href="/tos" />}
									className="text-accent-foreground hover:underline"
								>
									Terms of Service
								</BreadcrumbLink>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn={!!session} />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>
			</PageHeader>

			<main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-16">
				{children}
			</main>
		</div>
	);
}
