import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { Inter } from "next/font/google";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Toaster } from "@repo/ui/shadcn/components/ui/sonner";
import { SiteHeader } from "@repo/ui/components/site-header";
import { auth } from "@/lib/auth";
import { APP_NAME } from "@/lib/app-name";
import { isProduction } from "@/lib/is-production";
import { DevUserSwitcher } from "@/src/components/dev-user-switcher";
import { getHeaderAccountData } from "@/src/components/header-nav";
import { HeaderNavMenu, HeaderNavTrigger } from "@/src/components/header-nav-links";
import { CheckoutUpgradeToast } from "@/src/components/checkout-upgrade-toast";
import { ThemeProvider } from "@/src/components/theme-provider";
import "./globals.css";
import { Logo } from "@/src/components/logo";
import { FeedbackFloatingButton } from "@/src/components/feedback-floating-button";
import { SpeedInsights } from "@vercel/speed-insights/next"
const inter = Inter({
	subsets: ["latin"],
	weight: ["100", "200", "400", "500", "600", "700"],
	variable: "--font-sans",
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";
const SITE_DESCRIPTION =
	"Evidence-based therapeutic techniques from CBT, ACT, DBT and beyond — guided step-by-step, with AI woven through follow-up, insights, and progress tracking.";

export const metadata: Metadata = {
	metadataBase: new URL(appUrl),
	alternates: {
		canonical: "./",
	},
	icons: {
		icon: [
			{ url: "/icon", sizes: "32x32", type: "image/png" },
			{ url: "/icon-192.png", sizes: "192x192", type: "image/png" },
		],
		shortcut: "/favicon.ico",
		apple: "/apple-icon",
	},
	title: {
		default: `${APP_NAME} — Guided therapeutic techniques & AI-driven follow-up`,
		template: `%s | ${APP_NAME}`,
	},
	description: SITE_DESCRIPTION,
	applicationName: APP_NAME,
	keywords: [
		"therapy techniques",
		"CBT",
		"cognitive behavioral therapy",
		"ACT",
		"acceptance and commitment therapy",
		"DBT",
		"dialectical behavior therapy",
		"mental health",
		"self-guided therapy",
		"AI assistant",
		"interactive therapy",
		"AI therapy support",
	],
	authors: [{ name: "Joel Sandén", url: "mailto:me@joelsanden.se" }],
	creator: "Joel Sandén",
	category: "health",
	formatDetection: { telephone: false },
	openGraph: {
		type: "website",
		url: "/",
		siteName: APP_NAME,
		title: `${APP_NAME} — Guided therapeutic techniques & AI-driven follow-up`,
		description: SITE_DESCRIPTION,
		locale: "en_US",
	},
	twitter: {
		card: "summary_large_image",
		title: `${APP_NAME} — Guided therapeutic techniques & AI-driven follow-up`,
		description: SITE_DESCRIPTION,
	},
	robots: {
		index: true,
		follow: true,
		googleBot: { index: true, follow: true },
	},
};

const jsonLd = {
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "Organization",
			"@id": `${appUrl}/#organization`,
			name: APP_NAME,
			url: appUrl,
			logo: `${appUrl}/icon-512.png`,
		},
		{
			"@type": "WebSite",
			"@id": `${appUrl}/#website`,
			name: APP_NAME,
			url: appUrl,
			description: SITE_DESCRIPTION,
			publisher: { "@id": `${appUrl}/#organization` },
		},
	],
};

export default async function RootLayout({
	children,
	modal,
}: Readonly<{
	children: React.ReactNode;
	modal: React.ReactNode;
}>) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	const account = await getHeaderAccountData(!!session);

	return (
		<html lang="en" className={cn(inter.variable, "font-sans")} suppressHydrationWarning>
			<body className="font-sans">
				{/* Without JS the GSAP intro never runs, so its targets would stay
				    at the opacity 0 globals.css gives them while the root is
				    `pending` — unhide them instead. */}
				<noscript>
					<style>{`[data-gsap-intro="pending"] .gsap-intro-item{opacity:1}`}</style>
				</noscript>
				{/* Outside ThemeProvider on purpose: it is a client component, and a
				    <script> rendered inside a client subtree is one React warns about
				    ("scripts inside React components are never executed when rendering
				    on the client"). This one is server-authored data that only ever
				    needs to be in the HTML for a crawler to read, so it belongs on the
				    server side of that boundary. */}
				<script
					type="application/ld+json"
					// Static, server-authored data — no user input reaches this.
					dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
				/>
				<ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
					<SiteHeader>
						<SiteHeader.Brand>
							<Link href="/">
								<Logo />
							</Link>
						</SiteHeader.Brand>
						<SiteHeader.Content>
							<SiteHeader.Breadcrumb />
							<SiteHeader.Menu>
								<HeaderNavMenu account={account} />
							</SiteHeader.Menu>
						</SiteHeader.Content>
						<SiteHeader.MenuTrigger>
							<HeaderNavTrigger account={account} />
						</SiteHeader.MenuTrigger>
					</SiteHeader>

					<main>
						{children}
					</main>

					{modal}
					<Suspense fallback={null}>
						<CheckoutUpgradeToast />
					</Suspense>
					<Toaster />
					{!isProduction() && <DevUserSwitcher />}
					{account && <FeedbackFloatingButton shareFeedbackData={account.shareFeedbackData} />}
					<Analytics />
				</ThemeProvider>
				<SpeedInsights/>
			</body>
		</html>
	);
}
