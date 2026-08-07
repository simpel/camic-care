import type { Metadata } from "next";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Fraunces, Mr_Bedfort, Poppins, Roboto_Mono } from "next/font/google";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Toaster } from "@repo/ui/shadcn/components/ui/sonner";
import { getEntitlements } from "@repo/billing";
import { auth } from "@/lib/auth";
import { DevUserSwitcher } from "./dev-user-switcher";
import { StartSessionButton } from "./start-session-button";
import "./globals.css";

const poppins = Poppins({
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
	variable: "--font-sans",
});
const robotoMono = Roboto_Mono({
	subsets: ["latin"],
	weight: ["400", "500"],
	variable: "--font-mono",
});
const fraunces = Fraunces({
	subsets: ["latin"],
	weight: ["400", "500"],
	variable: "--font-heading",
});
const mrBedfort = Mr_Bedfort({
	subsets: ["latin"],
	weight: ["400"],
	variable: "--font-wordmark",
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const SITE_NAME = "Therapy";
const SITE_DESCRIPTION =
	"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond. Talk to Claude for free, or use the full app for AI insights, chat, and progress reports.";

export const metadata: Metadata = {
	metadataBase: new URL(appUrl),
	title: {
		default: `${SITE_NAME} — Guided therapeutic techniques, in conversation with Claude`,
		template: `%s | ${SITE_NAME}`,
	},
	description: SITE_DESCRIPTION,
	applicationName: SITE_NAME,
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
		"Claude",
		"AI therapy support",
	],
	authors: [{ name: "Joel Sandén", url: "mailto:me@joelsanden.se" }],
	creator: "Joel Sandén",
	category: "health",
	formatDetection: { telephone: false },
	openGraph: {
		type: "website",
		url: "/",
		siteName: SITE_NAME,
		title: `${SITE_NAME} — Guided therapeutic techniques, in conversation with Claude`,
		description: SITE_DESCRIPTION,
		locale: "en_US",
	},
	twitter: {
		card: "summary_large_image",
		title: `${SITE_NAME} — Guided therapeutic techniques, in conversation with Claude`,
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
			name: SITE_NAME,
			url: appUrl,
			logo: `${appUrl}/icon-512.png`,
		},
		{
			"@type": "WebSite",
			"@id": `${appUrl}/#website`,
			name: SITE_NAME,
			url: appUrl,
			description: SITE_DESCRIPTION,
			publisher: { "@id": `${appUrl}/#organization` },
		},
	],
};

export default async function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	const entitlements =
		session && !session.user.isAnonymous ? await getEntitlements(session.user.id) : null;
	const showStartSession = !!entitlements?.paid;

	return (
		<html
			lang="en"
			className={cn(
				poppins.variable,
				robotoMono.variable,
				fraunces.variable,
				mrBedfort.variable
			)}
		>
			<body className="font-sans">
				<script
					type="application/ld+json"
					// Static, server-authored data — no user input reaches this.
					dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
				/>
				{children}
				{showStartSession && <StartSessionButton />}
				<Toaster />
				{process.env.NODE_ENV !== "production" && <DevUserSwitcher />}
				<Analytics />
				<SpeedInsights />
			</body>
		</html>
	);
}
