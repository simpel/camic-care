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
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../header-nav";
import { StripeSyncButton } from "./stripe-sync-button";
import { LlmCostPanel } from "./llm-cost-panel";

export const metadata: Metadata = {
	title: "Admin: Billing",
};

export default function AdminBillingPage() {
	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/admin">
							<WordMark>Atarasia</WordMark>
						</Link>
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
									render={<Link href="/admin" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Admin
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">Billing</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>Admin</PageHeader.Eyebrow>
						<PageHeader.Title>Billing</PageHeader.Title>
						<PageHeader.Description>
							The Stripe catalog (billing meter, product, and prices) behind the
							paid plan. Normally set up once via{" "}
							<code>pnpm --filter @repo/billing setup:stripe</code> — use the
							button below to re-sync this environment&rsquo;s Stripe account
							without shell access, e.g. after the plan name changes in code.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-16">
				<LlmCostPanel />
				<StripeSyncButton />
			</div>
		</div>
	);
}
