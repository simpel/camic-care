import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getIntakeState } from "@repo/db/queries";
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
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { ProfileForm } from "@/src/features/profile/profile-form";

export const metadata: Metadata = {
	title: "Profile",
};

/**
 * Account identity: name, email, and the demographic basics (year of birth,
 * pronouns, what you do). Split from /about-you (#125), which keeps the
 * conversational notes and the formulation built from them as its own
 * top-level page, not a profile sub-page — this page is who you are, that
 * page is what you've shared.
 */
export default async function ProfilePage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}

	const intake = await getIntakeState(session.user.id);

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
							<BreadcrumbPage className="text-accent-foreground">Profile</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main className="max-w-prose">
					<PageIntro.Title>Profile</PageIntro.Title>
					<PageIntro.Description className="max-w-prose">
						Your name, email, and the basics &mdash; year of birth, pronouns, what
						you do.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="flex flex-col gap-6">
				<ProfileForm
					facts={{
						name: intake.name ?? "",
						birthYear: intake.birthYear?.toString() ?? "",
						pronouns: intake.pronouns ?? "",
						occupation: intake.occupation ?? "",
					}}
					email={session.user.email}
				/>
			</div>
		</div>
	);
}
