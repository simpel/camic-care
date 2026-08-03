import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { prisma } from "@repo/db";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Heading } from "@repo/ui/components/heading";
import { APP_NAME } from "@/lib/app-name";
import { publicPageMetadata } from "@/lib/metadata";
import { safeRedirectPath } from "@/lib/redirect";
import { JoinWaitlistForm } from "../../src/features/waitlist/join-waitlist-form";

export const metadata: Metadata = publicPageMetadata({
	title: "Join the waiting list",
	description:
		"Real therapeutic techniques, guided through conversation with Claude — free, forever. Join the waiting list for early access.",
	path: "/waitlist",
});

export default async function WaitlistPage({
	searchParams,
}: {
	searchParams: Promise<{ redirect?: string }>;
}) {
	const { redirect } = await searchParams;
	const redirectTarget = safeRedirectPath(redirect);
	const inviteHref = redirectTarget
		? `/invite?redirect=${encodeURIComponent(redirectTarget)}`
		: "/invite";

	const techniques = await prisma.technique.findMany({
		select: { name: true, description: true, slug: true },
		orderBy: { name: "asc" },
	});

	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink render={<Link href="/" />}>Home</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>Waiting list</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>
						{APP_NAME} techniques, guided through real conversation
					</PageIntro.Title>
					<PageIntro.Description>
						Evidence-based methods from CBT, ACT, DBT and beyond — free to use in Claude,
						forever.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col gap-12 px-4 py-12 sm:py-16">
				<div className="flex w-full max-w-md flex-col gap-4">
					<JoinWaitlistForm />
					<p className="text-muted-foreground text-sm">
						Already have a code?{" "}
						<Link href={inviteHref} className="underline underline-offset-2">
							Enter it here
						</Link>
					</p>
				</div>

				<ul className="flex flex-col gap-3">
					{WAITLIST_FEATURES.map((feature) => (
						<li key={feature.title} className="flex items-start gap-3 text-sm">
							<Check className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden />
							<span className="text-balance">
								<span className="font-medium text-foreground">{feature.title}.</span>{" "}
								<span className="text-muted-foreground">{feature.description}</span>
							</span>
						</li>
					))}
				</ul>

				{techniques.length > 0 && (
					<div className="flex flex-col gap-6 pt-4">
						<Heading size="h4">Available techniques</Heading>
						<div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
							{techniques.map((technique) => (
								<Link
									key={technique.name}
									href={`/techniques/${technique.slug}`}
									className="group flex flex-col gap-1.5"
								>
									<h3 className="text-base font-semibold group-hover:underline">
										{technique.name}
									</h3>
									<p className="text-muted-foreground text-sm text-balance">
										{technique.description}
									</p>
								</Link>
							))}
						</div>
					</div>
				)}
			</div>
		</div>
	);
}

const WAITLIST_FEATURES = [
	{
		title: "Proven techniques",
		description: "A full library of guided exercises, matched to what you're actually working through.",
	},
	{
		title: "Mood check-ins",
		description: "A quick daily log that builds into a real picture of how you're doing over time.",
	},
	{
		title: "See what's working",
		description: "Progress reports and AI insights connect the dots across sessions and check-ins.",
	},
] as const;
