import type { Metadata } from "next";
import { Fraunces, Mr_Bedfort, Poppins, Roboto_Mono } from "next/font/google";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Toaster } from "@repo/ui/shadcn/components/ui/sonner";
import { DevUserSwitcher } from "./dev-user-switcher";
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

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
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
				<Toaster />
				{process.env.NODE_ENV !== "production" && <DevUserSwitcher />}
			</body>
		</html>
	);
}
