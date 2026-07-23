import type { Metadata } from "next";
import { headers } from "next/headers";
import { Fraunces, Mr_Bedfort, Poppins, Roboto_Mono } from "next/font/google";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Toaster } from "@repo/ui/shadcn/components/ui/sonner";
import { getEntitlements } from "@repo/billing";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER } from "@/lib/redirect";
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

// Chat surfaces already have their own compose box docked at the bottom of
// the page — showing the fixed CTA there too would float on top of it. /you
// itself is now a dashboard (no compose box), so the floating CTA shows
// there too, alongside its own inline "Start new session" nudge.
function hidesStartSession(pathname: string | null): boolean {
	const path = pathname?.split("?")[0] ?? "";
	return path === "/you/session" || path.startsWith("/you/sessions/");
}

export default async function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	const entitlements =
		session && !session.user.isAnonymous ? await getEntitlements(session.user.id) : null;
	const showStartSession = !!entitlements?.paid && !hidesStartSession(h.get(PATHNAME_HEADER));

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
			</body>
		</html>
	);
}
