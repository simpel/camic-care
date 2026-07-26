import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getEntitlements } from "@repo/billing";
import { getTodaysCheckin } from "@repo/db/queries";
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
import { CHECKIN_TAG_OPTIONS } from "./checkin-tags";
import { CheckinWidget } from "./checkin-widget";
import { DashboardGrid } from "./dashboard-grid";
import { StatePanel } from "./state-panel";

export default async function YouPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	// Read in parallel: the widget renders server-derived state (so a reload or
	// a check-in logged from Claude shows the same thing), and both actions it
	// calls revalidate this path, which re-runs this read.
	const [entitlements, todaysCheckin] = await Promise.all([
		getEntitlements(user.id),
		getTodaysCheckin(user.id),
	]);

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
				<CheckinWidget
					todaysCheckin={
						todaysCheckin
							? {
									id: todaysCheckin.id,
									rating: todaysCheckin.rating,
									note: todaysCheckin.note ?? "",
									tags: todaysCheckin.tags,
								}
							: null
					}
					tagOptions={CHECKIN_TAG_OPTIONS}
				/>
				<StatePanel userId={user.id} paid={entitlements.paid} />
				<DashboardGrid userId={user.id} paid={entitlements.paid} />
			</div>
		</div>
	);
}
