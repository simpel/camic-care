import type { Metadata } from "next";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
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

export const metadata: Metadata = {
	title: "Therapy",
	description:
		"A guide through evidence-based therapeutic techniques. Talk to Claude for free, or use the full app for AI insights, chat, and progress reports.",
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
				{children}
				{showStartSession && <StartSessionButton />}
				<Toaster />
				{process.env.NODE_ENV !== "production" && <DevUserSwitcher />}
				<Analytics />
			</body>
		</html>
	);
}
