import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getEntitlements } from "@repo/billing";
import { CHECKIN_TAGS, type CheckinTag } from "@repo/db/queries";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { greetingForHour } from "@/lib/greeting";
import { CheckinWidget, type CheckinTagOption } from "./checkin-widget";
import { DashboardGrid } from "./dashboard-grid";
import { StatePanel } from "./state-panel";

// Human labels for CHECKIN_TAGS, in its order — kept here (a plain server
// module, not the "use server" checkin-actions.ts, which may only export
// async actions) so the check-in widget's tag chips can't drift from the
// CheckinTag enum without also getting a label. Passed down as a prop
// rather than imported directly, since @repo/db/queries constructs a
// PrismaClient at module load and can't be imported from "use client".
const CHECKIN_TAG_LABELS: Record<CheckinTag, string> = {
	sleep: "Sleep",
	social: "Social",
	work_stress: "Work stress",
	physical_symptoms: "Physical symptoms",
};

const CHECKIN_TAG_OPTIONS: CheckinTagOption[] = CHECKIN_TAGS.map((tag) => ({
	value: tag,
	label: CHECKIN_TAG_LABELS[tag],
}));

export default async function YouPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	const entitlements = await getEntitlements(user.id);

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>Therapy</WordMark></Link>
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
								<BreadcrumbPage className="text-accent-foreground">You</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{greeting}</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
				<CheckinWidget tagOptions={CHECKIN_TAG_OPTIONS} />
				<StatePanel userId={user.id} paid={entitlements.paid} />
				<DashboardGrid userId={user.id} paid={entitlements.paid} />
			</div>
		</div>
	);
}
