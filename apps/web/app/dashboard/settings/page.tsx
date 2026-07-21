import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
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
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { LogoutButton } from "../logout-button";
import { McpUrlCopy } from "../../mcp-url-copy";
import { CadencePicker } from "./cadence-picker";
import type { ReportCadence } from "./cadence";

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

	const [entitlements, reportPreference] = await Promise.all([
		getEntitlements(user.id),
		prisma.reportPreference.findUnique({ where: { userId: user.id } }),
	]);

	// ReportPreference defaults to "weekly" when no row exists yet — matches
	// the schema default and the cron route's "effective cadence" reading.
	const cadence: ReportCadence =
		reportPreference?.cadence === "monthly" || reportPreference?.cadence === "off"
			? reportPreference.cadence
			: "weekly";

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
								<BreadcrumbPage className="text-accent-foreground">Settings</BreadcrumbPage>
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
						<PageHeader.Title>Settings</PageHeader.Title>
						<PageHeader.Description>
							Account preferences, including how often you hear from us.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-12 sm:py-16">
				<section className="flex flex-col gap-4">
					<h2 className="text-2xl font-semibold">Progress reports</h2>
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
					<h2 className="text-2xl font-semibold">Connect to Claude</h2>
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
