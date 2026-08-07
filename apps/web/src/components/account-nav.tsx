"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/shadcn/components/ui/select";

const ITEMS = [
	{ key: "profile", label: "Profile", href: "/account/profile" },
	{ key: "about-you", label: "About you", href: "/account/about-you" },
	{ key: "settings", label: "Settings", href: "/account/settings" },
	{ key: "billing", label: "Billing", href: "/account/billing" },
] as const;

export function AccountNav({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
	const pathname = usePathname();
	const router = useRouter();

	if (variant === "mobile") {
		return (
			<Select value={pathname ?? ""} onValueChange={(val) => router.push(val as string)}>
				<SelectTrigger aria-label="Account Menu" className="w-full">
					<SelectValue placeholder="Select a page" />
				</SelectTrigger>
				<SelectContent>
					{ITEMS.map((item) => (
						<SelectItem key={item.key} value={item.href}>
							{item.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		);
	}

	return (
		<nav className="flex flex-col gap-1" aria-label="Account">
			{ITEMS.map((item) => {
				const isActive = pathname === item.href;
				return (
					<Button
						key={item.key}
						variant={isActive ? "secondary" : "ghost"}
						className="justify-start"
						render={<Link href={item.href} />}
						nativeButton={false}
						aria-current={isActive ? "page" : undefined}
					>
						{item.label}
					</Button>
				);
			})}
		</nav>
	);
}
