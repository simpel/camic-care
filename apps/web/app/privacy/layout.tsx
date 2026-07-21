import type { Metadata } from "next";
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

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
	metadataBase: new URL(appUrl),
	title: "Privacy | Therapy",
	description:
		"What Therapy collects, why, who it's shared with, and how to get it deleted.",
};

export default function PrivacyLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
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
									render={<Link href="/privacy" />}
									className="text-accent-foreground hover:underline"
								>
									Privacy
								</BreadcrumbLink>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction>
							<WordMark>Therapy</WordMark>
						</PageHeader.BreadcrumbAction>
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>
			</PageHeader>

			<main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-16">
				{children}
			</main>
		</div>
	);
}
