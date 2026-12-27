"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";

export function ThemeFooterToggle({ className }: { className?: string }) {
	const { theme, setTheme } = useTheme();
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	const options = [
		{ value: "light", label: "Light", icon: Sun },
		{ value: "dark", label: "Dark", icon: Moon },
		{ value: "system", label: "System", icon: Monitor },
	] as const;

	return (
		<div
			className={cn(
				"inline-flex items-center rounded-full border border-border bg-muted/50 p-0.5 text-xs font-medium",
				className
			)}
			role="radiogroup"
			aria-label="Theme selector"
		>
			{options.map((opt) => {
				const Icon = opt.icon;
				const isSelected = mounted && theme === opt.value;
				return (
					<button
						key={opt.value}
						type="button"
						role="radio"
						aria-checked={isSelected}
						onClick={() => setTheme(opt.value)}
						className={cn(
							"flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-all duration-200 cursor-pointer",
							isSelected
								? "bg-background text-foreground shadow-xs font-medium"
								: "text-muted-foreground hover:text-foreground"
						)}
					>
						<Icon className="size-3.5" />
						<span>{opt.label}</span>
					</button>
				);
			})}
		</div>
	);
}
