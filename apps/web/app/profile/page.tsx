import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getIntakeState } from "@repo/db/queries";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { ProfileNav } from "@/src/components/profile-nav";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { ProfileForm } from "../../src/features/profile/profile-form";

export const metadata: Metadata = {
	title: "Profile",
};

/**
 * Account identity: name, email, and the demographic basics (year of birth,
 * pronouns, what you do). Split from /profile/about-you (#125), which keeps
 * the conversational notes and the formulation built from them — this page
 * is who you are, that page is what you've shared.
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
				<BackRow label="Profile" />
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>Profile</PageIntro.Title>
					<PageIntro.Description>
						Your name, email, and the basics &mdash; year of birth, pronouns, what
						you do.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard px-4 pb-4">
				<ProfileNav current="profile" />
			</div>

			<div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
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
