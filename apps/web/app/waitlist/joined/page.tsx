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

export const metadata: Metadata = publicPageMetadata({
	title: "You're on the list",
	description: "Thanks for joining the waiting list.",
	path: "/waitlist/joined",
});

/**
 * The one "you're on the list" landing page, shared by both ways to end up
 * here: the standalone /waitlist form's own submission (join-waitlist-form.tsx
 * redirects here on success) and the signed /api/waitlist/join link the
 * "join the waitlist" prompt email sends (lib/auth.ts's `sendMagicLink`,
 * when the address has no account and no active invite). One page, one
 * message, regardless of entry point.
 */
export default function WaitlistJoinedPage() {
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
							<BreadcrumbLink render={<Link href="/waitlist" />}>Waiting list</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>You&apos;re on the list</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
				<div className="flex w-full max-w-sm flex-col items-center gap-4">
					<Heading as="h1">You&rsquo;re on the list</Heading>
					<p className="text-lg text-muted-foreground text-balance">
						We&rsquo;ll email you an invite code as soon as a spot opens up — no need to do
						anything else in the meantime.
					</p>
				</div>
			</main>
		</div>
	);
}
