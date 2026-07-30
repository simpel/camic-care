import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";
import { Heading } from "@repo/ui/components/heading";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { McpUrlCopy } from "../../../src/components/mcp-url-copy";
import { CadencePicker } from "../../../src/features/you/settings/cadence-picker";
import type { ReportCadence } from "../../../src/features/you/settings/cadence";
import { CheckinEmailPicker } from "../../../src/features/you/settings/checkin-email-picker";
import { DEFAULT_CHECKIN_EMAIL_SETTING, type CheckinEmailSetting } from "../../../src/features/you/settings/checkin-email";
import { SessionInviteToggle } from "../../../src/features/you/settings/session-invite-toggle";

export const metadata: Metadata = {
	title: "Settings",
};

export default async function SettingsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const mcpUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/mcp`;

	const profileId = await resolveProfileId(user.id);
	const [entitlements, reportPreference, checkinEmailPreference, sessionInvitePreference] = await Promise.all([
		getEntitlements(user.id),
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
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>{APP_NAME}</WordMark></Link>
					</PageHeader.Brand>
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
									render={<Link href="/you" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									You
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">Settings</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>Settings</PageHeader.Title>
						<PageHeader.Description>
							Account preferences, including how often you hear from us.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-12 sm:py-16">
				<section className="flex flex-col gap-4">
					<Heading>Progress reports</Heading>
					{!entitlements.paid && (
						<div className="flex flex-col gap-3 border-2 border-primary bg-primary/5 p-4 text-sm sm:p-6">
							<p className="text-balance">
								Progress reports are part of {PAID_PLAN_NAME} &mdash; a narrative recap of
								your themes, technique effectiveness, and mood patterns, emailed weekly or
								monthly. You can set your preferred cadence now; it&rsquo;ll take effect
								once you&rsquo;re subscribed.
							</p>
							<Button size="sm" render={<Link href="/pricing" />} nativeButton={false} className="self-start">
								See plans
							</Button>
						</div>
					)}
					<Card>
						<CardHeader>
							<CardDescription>Email cadence</CardDescription>
							<CardTitle className="text-lg font-medium">How often you hear from us</CardTitle>
						</CardHeader>
						<CardContent>
							<CadencePicker initialCadence={cadence} />
						</CardContent>
					</Card>
				</section>

				<section className="flex flex-col gap-4">
					<Heading>Check-in emails</Heading>
					{!entitlements.paid && (
						<div className="flex flex-col gap-3 border-2 border-primary bg-primary/5 p-4 text-sm sm:p-6">
							<p className="text-balance">
								Check-in emails are part of {PAID_PLAN_NAME} &mdash; log your mood in one
								click, right from your inbox, daily or weekly. You can set your
								preference now; it&rsquo;ll take effect once you&rsquo;re subscribed.
							</p>
							<Button size="sm" render={<Link href="/pricing" />} nativeButton={false} className="self-start">
								See plans
							</Button>
						</div>
					)}
					<Card>
						<CardHeader>
							<CardDescription>Check-in email</CardDescription>
							<CardTitle className="text-lg font-medium">A quick mood check-in by email</CardTitle>
						</CardHeader>
						<CardContent>
							<CheckinEmailPicker initialSetting={checkinEmailSetting} />
						</CardContent>
					</Card>
				</section>

				<section className="flex flex-col gap-4">
					<Heading>Session invites</Heading>
					<p className="text-sm text-muted-foreground text-balance">
						Occasionally, a real pattern in your check-ins &mdash; not a schedule &mdash; may
						earn an email inviting you to start a session. Off by default.
					</p>
					{!entitlements.paid && (
						<div className="flex flex-col gap-3 border-2 border-primary bg-primary/5 p-4 text-sm sm:p-6">
							<p className="text-balance">
								Session invites are part of {PAID_PLAN_NAME} &mdash; you can set your
								preference now; it&rsquo;ll take effect once you&rsquo;re subscribed.
							</p>
							<Button size="sm" render={<Link href="/pricing" />} nativeButton={false} className="self-start">
								See plans
							</Button>
						</div>
					)}
					<Card>
						<CardHeader>
							<CardDescription>Session-invite email</CardDescription>
							<CardTitle className="text-lg font-medium">Let a real pattern ask, not a schedule</CardTitle>
						</CardHeader>
						<CardContent>
							<SessionInviteToggle initialEnabled={sessionInvitePreference?.enabled ?? false} />
						</CardContent>
					</Card>
				</section>

				<section className="flex flex-col gap-4">
					<Heading>Connect to Claude</Heading>
					<p className="text-sm text-muted-foreground text-balance">
						Copy this link into Claude (Settings &rarr; Connectors) to talk
						through techniques with Claude &mdash; free, forever.
					</p>
					<McpUrlCopy url={mcpUrl} />
				</section>
			</div>
		</div>
	);
}
