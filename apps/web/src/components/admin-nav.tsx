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
	{ key: "dashboard", label: "Dashboard", href: "/admin/dashboard" },
	{ key: "users", label: "Users", href: "/admin/users" },
	{ key: "waitinglist", label: "Waiting list", href: "/admin/waitinglist" },
	{ key: "usage", label: "Usage", href: "/admin/usage" },
	{ key: "billing", label: "Billing", href: "/admin/billing" },
	{ key: "feedback", label: "Feedback", href: "/admin/feedback" },
	{ key: "content", label: "Content", href: "/admin/content" },
	{ key: "images", label: "Images", href: "/admin/images" },
	{ key: "schools", label: "Schools", href: "/admin/schools" },
	{ key: "areas", label: "Areas", href: "/admin/areas" },
] as const;

export function AdminNav({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
	const pathname = usePathname();
	const router = useRouter();

	const activeItem = ITEMS.find(
		(item) =>
			pathname === item.href ||
			(item.href !== "/admin/dashboard" && pathname?.startsWith(item.href)),
	);

	if (variant === "mobile") {
		return (
			<Select
				value={activeItem?.href ?? ""}
				onValueChange={(val) => router.push(val as string)}
			>
				<SelectTrigger aria-label="Admin Menu" className="w-full">
					<SelectValue placeholder="Select an admin page" />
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
		<nav className="flex flex-col gap-1" aria-label="Admin">
			{ITEMS.map((item) => {
				const isActive = activeItem?.key === item.key;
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
