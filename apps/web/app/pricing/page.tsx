import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { getEntitlements } from "@repo/billing";
import { auth } from "@/lib/auth";
import {
	FREE_FEATURES,
	INCLUDED_TOKENS_LABEL,
	OVERAGE_PRICE_LABEL,
	PAID_FEATURES,
	PAID_PLAN_NAME,
	PAID_PLAN_PRICE_USD,
} from "@/lib/pricing";
import { CheckoutButton } from "../checkout-button";
import { FeatureList } from "../feature-list";
import { HeaderNav } from "../header-nav";
import { McpUrlCopy } from "../mcp-url-copy";
import { PrivacyNote } from "./privacy-note";

export const metadata: Metadata = {
	title: "Pricing",
	description:
		"Free vs Deep Analytics — talk to Claude for free, or unlock the full in-app experience (chat, AI insights, progress reports) for $9/month.",
};

export default async function PricingPage() {
	const session = await auth.api.getSession({ headers: await headers() });
	const mcpUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/mcp`;

	// CTA logic:
	//  - signed out            -> link to /sign-in
	//  - signed in, anonymous  -> prompt to create a full account (also /sign-in)
	//  - signed in, free       -> "Upgrade" button that starts Stripe Checkout
	//  - signed in, subscribed -> link to /you/billing to manage it
	let cta: React.ReactNode;
	if (!session) {
		cta = (
			<Button render={<Link href="/sign-in" />} nativeButton={false}>
				Sign up
			</Button>
		);
	} else if (session.user.isAnonymous) {
		cta = (
			<div className="flex flex-col items-start gap-2">
				<Button render={<Link href="/sign-in" />} nativeButton={false}>
					Create a full account
				</Button>
				<p className="text-sm text-muted-foreground text-balance">
					You&rsquo;re using a guest session right now &mdash; create a full
					account first, then subscribe.
				</p>
			</div>
		);
	} else {
		const entitlements = await getEntitlements(session.user.id);
		cta = entitlements.paid ? (
			<Button variant="outline" render={<Link href="/you/billing" />} nativeButton={false}>
				Manage subscription
			</Button>
		) : (
			<CheckoutButton />
		);
	}

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/"><WordMark>Therapy</WordMark></Link>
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
								<BreadcrumbPage className="text-accent-foreground">
									Pricing
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn={!!session} />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>Simple, honest pricing</PageHeader.Title>
						<PageHeader.Description>
							Two ways to use Therapy: basic access through Claude is free,
							forever. {PAID_PLAN_NAME} unlocks deep analytics, in Claude and
							here on the web app &mdash; memory across conversations, session
							history and analysis, AI insights, in-app chat, and emailed
							reports — for ${PAID_PLAN_PRICE_USD}/month.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-12 sm:py-16">
				<div className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2">
					<div className="relative flex flex-col gap-6 border-2 border-border bg-secondary p-6 pt-9 shadow-sm">
						<h2 className="absolute top-0 left-4 -translate-y-1/2 border-2 border-foreground/20 bg-secondary px-3 py-1.5 text-xs font-semibold shadow-sm">
							Free, in Claude
						</h2>
						<div className="flex flex-col gap-1">
							<p className="text-4xl font-semibold">$0</p>
							<p className="text-sm text-muted-foreground">
								Basic access, forever, on every account. No credit card
								required &mdash; no app to sign into either. It runs as a
								connector inside Claude itself, not on this website.
							</p>
						</div>
						<FeatureList features={FREE_FEATURES} />
						<div className="mt-auto flex flex-col gap-2 pt-2">
							<p className="text-xs font-medium text-foreground">
								Get started: paste this link into Claude (Settings &rarr;
								Connectors):
							</p>
							<McpUrlCopy url={mcpUrl} />
						</div>
					</div>

					<div className="relative flex flex-col gap-6 border-2 border-primary bg-primary/5 p-6 pt-9 shadow-md">
						<h2 className="absolute top-0 left-4 -translate-y-1/2 border-2 border-primary-foreground/30 bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm">
							{PAID_PLAN_NAME}
						</h2>
						<div className="flex flex-col gap-1">
							<p className="text-4xl font-semibold">
								${PAID_PLAN_PRICE_USD}
								<span className="text-lg font-normal text-muted-foreground">
									/month
								</span>
							</p>
							<p className="text-sm text-muted-foreground text-balance">
								Deep analytics, in Claude and here on the web app. Includes{" "}
								{INCLUDED_TOKENS_LABEL}. Optional overage after that:{" "}
								{OVERAGE_PRICE_LABEL}, off by default.
							</p>
						</div>
						<FeatureList features={PAID_FEATURES} />
						<div className="mt-auto pt-2">{cta}</div>
					</div>
				</div>

				<PrivacyNote />
			</div>
		</div>
	);
}
