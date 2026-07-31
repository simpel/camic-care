import type { Metadata } from "next";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import { Instrument_Serif, Poppins, Roboto_Mono, Zalando_Sans_Expanded } from "next/font/google";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Toaster } from "@repo/ui/shadcn/components/ui/sonner";
import { getEntitlements } from "@repo/billing";
import { auth } from "@/lib/auth";
import { APP_NAME } from "@/lib/app-name";
import { DevUserSwitcher } from "../src/components/dev-user-switcher";
import { StartSessionButton } from "../src/components/start-session-button";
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
const instrumentSerif = Instrument_Serif({
	subsets: ["latin"],
	weight: ["400"],
	variable: "--font-heading",
});
const zalandoSans = Zalando_Sans_Expanded({
	subsets: ["latin"],
	weight: ["200"],
	variable: "--font-wordmark",
	adjustFontFallback: false,
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const SITE_DESCRIPTION =
	"A guide through evidence-based therapeutic techniques from CBT, ACT, DBT and beyond. Talk to Claude for free, or use the full app for AI insights, chat, and progress reports.";

export const metadata: Metadata = {
	metadataBase: new URL(appUrl),
	title: {
		default: `${APP_NAME} — Guided therapeutic techniques, in conversation with Claude`,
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
		siteName: APP_NAME,
		title: `${APP_NAME} — Guided therapeutic techniques, in conversation with Claude`,
		description: SITE_DESCRIPTION,
		locale: "en_US",
	},
	twitter: {
		card: "summary_large_image",
		title: `${APP_NAME} — Guided therapeutic techniques, in conversation with Claude`,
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
				instrumentSerif.variable,
				zalandoSans.variable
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
			</body>
		</html>
	);
}
