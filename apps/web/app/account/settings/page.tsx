import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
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
import { Section } from "@repo/ui/components/section";
import { requireAppAccess } from "@/lib/require-app-access";
import { PATHNAME_HEADER } from "@/lib/redirect";
import { CadencePicker } from "@/src/features/profile/settings/cadence-picker";
import type { ReportCadence } from "@/src/features/profile/settings/cadence";
import { CheckinEmailPicker } from "@/src/features/profile/settings/checkin-email-picker";
import { DEFAULT_CHECKIN_EMAIL_SETTING, type CheckinEmailSetting } from "@/src/features/profile/settings/checkin-email";
import { SessionInviteToggle } from "@/src/features/profile/settings/session-invite-toggle";

export const metadata: Metadata = {
	title: "Settings",
};

function SettingsRow({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		// No `max-w-prose` here or on the label: the measure is set once on the
		// column wrapper below, and a short label in a flex row never reaches
		// 65ch anyway.
		<div className="flex flex-col gap-2 border-b border-border py-4 last:border-none sm:flex-row sm:items-start sm:justify-between sm:gap-4">
			<span className="text-sm font-medium">{label}</span>
			{children}
		</div>
	);
}

export default async function SettingsPage() {
	const h = await headers();
	const session = await requireAppAccess(h.get(PATHNAME_HEADER));
	const user = session.user;

	const profileId = await resolveProfileId(user.id);
	const [reportPreference, checkinEmailPreference, sessionInvitePreference] = await Promise.all([
		prisma.reportPreference.findUnique({ where: { profileId } }),
		prisma.checkinEmailPreference.findUnique({ where: { profileId } }),
		prisma.sessionInvitePreference.findUnique({ where: { profileId } }),
	]);

	// ReportPreference defaults to "weekly" when no row exists yet — matches
	// the schema default and the cron route's "effective cadence" reading.
	const cadence: ReportCadence =
		reportPreference?.cadence === "monthly" || reportPreference?.cadence === "off"
			? reportPreference.cadence
			: "weekly";

	// CheckinEmailPreference defaults to off/weekly when no row exists —
	// matches the schema defaults. The picker only offers daily/weekly, so a
	// stored "off" cadence (unreachable via the picker) falls back to weekly.
	const checkinEmailSetting: CheckinEmailSetting = checkinEmailPreference
		? {
			enabled: checkinEmailPreference.enabled,
			cadence: checkinEmailPreference.cadence === "daily" ? "daily" : "weekly",
		}
		: DEFAULT_CHECKIN_EMAIL_SETTING;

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
							<BreadcrumbPage className="text-accent-foreground">Settings</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main className="max-w-prose">
					<PageIntro.Title>Settings</PageIntro.Title>
				</PageIntro.Main>
			</PageIntro>

			<div className="flex flex-col gap-6">
				<Section>
					<Section.Heading>Notifications</Section.Heading>
					<Section.Content>
						<div className="flex flex-col max-w-prose">
							<SettingsRow label="Progress report emails">
								<CadencePicker initialCadence={cadence} />
							</SettingsRow>

							<SettingsRow label="Check-in reminders">
								<CheckinEmailPicker initialSetting={checkinEmailSetting} />
							</SettingsRow>

							<SettingsRow label="Session invites">
								<SessionInviteToggle initialEnabled={sessionInvitePreference?.enabled ?? false} />
							</SettingsRow>
						</div>
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
