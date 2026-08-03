import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { McpUrlCopy } from "../../../src/components/mcp-url-copy";
import { CadencePicker } from "../../../src/features/profile/settings/cadence-picker";
import type { ReportCadence } from "../../../src/features/profile/settings/cadence";
import { CheckinEmailPicker } from "../../../src/features/profile/settings/checkin-email-picker";
import { DEFAULT_CHECKIN_EMAIL_SETTING, type CheckinEmailSetting } from "../../../src/features/profile/settings/checkin-email";
import { SessionInviteToggle } from "../../../src/features/profile/settings/session-invite-toggle";

export const metadata: Metadata = {
	title: "Settings",
};

function SettingsRow({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex flex-col gap-2 border-b border-border py-4 last:border-none sm:flex-row sm:items-start sm:justify-between sm:gap-4">
			<span className="text-sm font-medium">{label}</span>
			{children}
		</div>
	);
}

export default async function SettingsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const mcpUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/mcp`;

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
		<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-8">
			<BackRow label="Settings" />

			<div className="flex flex-col">
				<SettingsRow label="About you">
					<div className="flex w-full flex-col gap-2 sm:max-w-sm">
						<Link
							href="/profile/intake"
							className="text-sm font-medium underline underline-offset-4 hover:text-accent-foreground"
						>
							Read and edit what I know about you
						</Link>
						<p className="text-xs text-muted-foreground text-balance">
							What you&rsquo;ve told me about yourself, and the summary I read
							before every conversation.
						</p>
					</div>
				</SettingsRow>

				<SettingsRow label="Progress report emails">
					<CadencePicker initialCadence={cadence} />
				</SettingsRow>

				<SettingsRow label="Check-in reminders">
					<CheckinEmailPicker initialSetting={checkinEmailSetting} />
				</SettingsRow>

				<SettingsRow label="Session invites">
					<SessionInviteToggle initialEnabled={sessionInvitePreference?.enabled ?? false} />
				</SettingsRow>

				<SettingsRow label="Connect to Claude">
					<div className="flex w-full flex-col gap-2 sm:max-w-sm">
						<McpUrlCopy url={mcpUrl} />
						<p className="text-xs text-muted-foreground text-balance">
							Copy this link into Claude (Settings &rarr; Connectors) to talk through
							techniques with Claude &mdash; free, forever.
						</p>
					</div>
				</SettingsRow>
			</div>
		</div>
	);
}
