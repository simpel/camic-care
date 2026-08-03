import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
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

// Pure gate page (#118 follow-up): the techniques list this used to render
// below the form is public on its own now (/techniques, /areas — see
// proxy.ts), so this page has one job left — get an email, and give the
// handful of reasons that make giving one worth it. No card chrome (the
// design system reserves Card for a genuinely distinct object, not a form
// wrapper); the reasons live directly on the page background like the
// composer's own quick-action copy does.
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

			<div className="mx-auto flex min-h-[70vh] w-full flex-1 container-chat flex-col justify-center gap-10 px-4 py-24">
				<div className="flex flex-col gap-3">
					<h1 className="text-4xl font-medium text-balance sm:text-5xl">
						{APP_NAME} techniques, guided through real conversation
					</h1>
					<p className="text-lg text-muted-foreground text-balance">
						Evidence-based methods from CBT, ACT, DBT and beyond — free to use in Claude,
						forever. We&rsquo;re onboarding gradually; join the list and we&rsquo;ll email you
						when it&rsquo;s your turn.
					</p>
				</div>

				<div className="flex flex-col gap-4">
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
							<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden />
							<span className="text-balance">
								<span className="font-medium text-foreground">{feature.title}.</span>{" "}
								<span className="text-muted-foreground">{feature.description}</span>
							</span>
						</li>
					))}
				</ul>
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
