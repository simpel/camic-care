"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import type { NavSection } from "./header-nav-config";

export interface SideNavProps {
	sections: readonly NavSection[];
	ariaLabel: string;
	variant?: "desktop" | "mobile";
}

function isItemActive(pathname: string, href: string): boolean {
	if (pathname === href) return true;
	if (href !== "/" && href !== "/admin/dashboard" && pathname?.startsWith(`${href}/`)) {
		return true;
	}
	return false;
}

export function SideNav({ sections, ariaLabel, variant = "desktop" }: SideNavProps) {
	const pathname = usePathname() ?? "";
	const router = useRouter();

	const allItems = sections.flatMap((section) => section.items);

	const activeItem = allItems.find((item) => isItemActive(pathname, item.href));

	if (variant === "mobile") {
		return (
			<Select
				value={activeItem?.href ?? ""}
				onValueChange={(val) => router.push(val as string)}
			>
				<SelectTrigger aria-label={ariaLabel} className="w-full">
					<SelectValue placeholder="Select a page" />
				</SelectTrigger>
				<SelectContent>
					{sections.map((section, sectionIdx) => (
						<SelectGroup key={section.title || sectionIdx}>
							{section.title && <SelectLabel>{section.title}</SelectLabel>}
							{section.items.map((item) => (
								<SelectItem key={item.key} value={item.href}>
									{item.label}
								</SelectItem>
							))}
						</SelectGroup>
					))}
				</SelectContent>
			</Select>
		);
	}

	return (
		<nav className="flex flex-col gap-6" aria-label={ariaLabel}>
			{sections.map((section, sectionIdx) => (
				<div key={section.title || sectionIdx} className="flex flex-col gap-1.5">
					{section.title && (
						<div className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
							{section.title}
						</div>
					)}
					<div className="flex flex-col gap-0.5">
						{section.items.map((item) => {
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
					</div>
				</div>
			))}
		</nav>
	);
}
