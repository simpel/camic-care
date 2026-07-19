import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@repo/db";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { WordMark } from "@repo/ui/components/word-mark";
import { relativeTime } from "@/lib/relative-time";
import { LogoutButton } from "../../logout-button";

export default async function SessionDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const summary = await prisma.conversationSummary.findFirst({
		where: { id, userId: user.id },
	});

	if (!summary) {
		notFound();
	}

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
									render={<Link href="/dashboard" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Dashboard
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbLink
									render={<Link href="/dashboard/sessions" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Sessions
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									{summary.title}
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<LogoutButton />
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction>
							<WordMark>Therapy</WordMark>
						</PageHeader.BreadcrumbAction>
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{relativeTime(summary.createdAt)}</PageHeader.Eyebrow>
						<PageHeader.Title>{summary.title}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-2xl flex-col gap-16 px-4 py-16">
				<section className="flex flex-col gap-4">
					<p className="text-lg leading-relaxed text-muted-foreground text-balance">
						{summary.summary}
					</p>
				</section>
			</div>
		</div>
	);
}
