import type { Metadata } from "next";
import Link from "next/link";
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
import { JoinWaitlistForm } from "../../src/features/waitlist/join-waitlist-form";

export const metadata: Metadata = publicPageMetadata({
	title: "Join the waiting list",
	description:
		"Real therapeutic techniques, guided through conversation with Claude — free, forever. Join the waiting list for early access.",
	path: "/waitlist",
});

// Pure gate page (#118 follow-up): the techniques list this used to render
// below the form is public on its own now (/techniques), so this page has
// one job left — get an email. No card chrome (the design system reserves
// Card for a genuinely distinct object, not a form wrapper).
export default function WaitlistPage() {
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

			<main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
				<div className="flex w-full container-standard flex-col items-center gap-8">
					<div className="flex flex-col items-center gap-3">
						<Heading as="h1">Join the waiting list</Heading>
						<p className="text-lg text-muted-foreground text-balance max-w-prose">
							We&rsquo;re onboarding gradually. Leave your email and we&rsquo;ll send you an
							invite.
						</p>
					</div>
					<div className="max-w-sm w-full">

						<JoinWaitlistForm variant="stacked" />
					</div>
				</div>
			</main>
		</div>
	);
}
