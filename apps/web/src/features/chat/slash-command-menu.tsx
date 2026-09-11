"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Sparkles, Activity, Target, Lightbulb, FileText, Command } from "lucide-react";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { ScrollArea } from "@repo/ui/shadcn/components/ui/scroll-area";
import { cn } from "@repo/ui/shadcn/lib/utils";
import {
	UTILITY_COMMANDS,
	searchSkills,
	type TechniqueSkill,
	type UtilityCommand,
} from "./skills-registry";

export type SlashCommandMenuProps = {
	query: string;
	onSelect: (command: string) => void;
	onClose: () => void;
	className?: string;
};

export function SlashCommandMenu({
	query,
	onSelect,
	onClose,
	className,
}: SlashCommandMenuProps) {
	const [selectedIndex, setSelectedIndex] = useState(0);
	const listRef = useRef<HTMLDivElement>(null);

	type CommandItem =
		| { kind: "skill"; skill: TechniqueSkill }
		| { kind: "utility"; utility: UtilityCommand };

	const items: CommandItem[] = useMemo(() => {
		const cleanQuery = query.startsWith("/") ? query.slice(1) : query;
		const matchedSkills = searchSkills(cleanQuery);
		const matchedUtilities = UTILITY_COMMANDS.filter(
			(u) =>
				u.command.includes(cleanQuery.toLowerCase()) ||
				u.name.toLowerCase().includes(cleanQuery.toLowerCase()) ||
				u.aliases.some((a) => a.includes(cleanQuery.toLowerCase()))
		);
		return [
			...matchedSkills.map((skill): CommandItem => ({ kind: "skill", skill })),
			...matchedUtilities.map((utility): CommandItem => ({ kind: "utility", utility })),
		];
	}, [query]);

	useEffect(() => {
		setSelectedIndex(0);
	}, [query]);

	useEffect(() => {
		function handleKeyDown(e: KeyboardEvent) {
			if (items.length === 0) return;
			if (e.key === "ArrowDown") {
				e.preventDefault();
				setSelectedIndex((prev) => (prev + 1) % items.length);
			} else if (e.key === "ArrowUp") {
				e.preventDefault();
				setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
			} else if (e.key === "Enter" || e.key === "Tab") {
				e.preventDefault();
				const selected = items[selectedIndex];
				if (selected) {
					const cmd = selected.kind === "skill" ? selected.skill.command : selected.utility.command;
					onSelect(`/${cmd}`);
				}
			} else if (e.key === "Escape") {
				e.preventDefault();
				onClose();
			}
		}

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [items, selectedIndex, onSelect, onClose]);

	if (items.length === 0) return null;

	return (
		<div
			ref={listRef}
			className={cn(
				"absolute bottom-full left-0 right-0 mb-2 z-50 overflow-hidden rounded-xl border border-border/60 bg-popover/95 backdrop-blur-md shadow-2xl text-popover-foreground animate-in fade-in-0 slide-in-from-bottom-2 duration-200 max-h-72 flex flex-col",
				className
			)}
		>
			<div className="flex items-center justify-between border-b border-border/40 px-3 py-1.5 text-xs text-muted-foreground bg-muted/30">
				<div className="flex items-center gap-1.5">
					<Command className="size-3" />
					<span className="font-medium">Run Therapy Skill</span>
				</div>
				<span className="text-[10px]">Use ↑↓ to navigate, Enter to select</span>
			</div>
			<ScrollArea className="overflow-y-auto max-h-60 p-1">
				<div className="flex flex-col gap-0.5">
					{items.map((item, idx) => {
						const isSelected = idx === selectedIndex;
						if (item.kind === "skill") {
							const { skill } = item;
							return (
								<button
									key={skill.slug}
									type="button"
									onClick={() => onSelect(`/${skill.command}`)}
									onMouseEnter={() => setSelectedIndex(idx)}
									className={cn(
										"flex items-center justify-between w-full text-left px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer",
										isSelected
											? "bg-accent text-accent-foreground font-medium"
											: "hover:bg-muted/50 text-foreground/90"
									)}
								>
									<div className="flex items-center gap-2.5 min-w-0">
										<div className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
											<Sparkles className="size-3.5" />
										</div>
										<div className="flex flex-col min-w-0">
											<div className="flex items-center gap-1.5">
												<span className="font-mono text-xs text-primary font-semibold">
													/{skill.command}
												</span>
												<span className="text-xs text-foreground/80 truncate">
													· {skill.name}
												</span>
											</div>
											<span className="text-[11px] text-muted-foreground truncate leading-tight">
												{skill.tagline}
											</span>
										</div>
									</div>
									<Badge variant="outline" className="text-[10px] uppercase font-mono shrink-0 ml-2">
										{skill.school}
									</Badge>
								</button>
							);
						}

						const { utility } = item;
						return (
							<button
								key={utility.command}
								type="button"
								onClick={() => onSelect(`/${utility.command}`)}
								onMouseEnter={() => setSelectedIndex(idx)}
								className={cn(
									"flex items-center justify-between w-full text-left px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer",
									isSelected
										? "bg-accent text-accent-foreground font-medium"
										: "hover:bg-muted/50 text-foreground/90"
								)}
							>
								<div className="flex items-center gap-2.5 min-w-0">
									<div className="flex size-6 items-center justify-center rounded-md bg-secondary text-foreground shrink-0">
										{utility.action === "checkin" && <Activity className="size-3.5" />}
										{utility.action === "goals" && <Target className="size-3.5" />}
										{utility.action === "insights" && <Lightbulb className="size-3.5" />}
										{utility.action === "reports" && <FileText className="size-3.5" />}
									</div>
									<div className="flex flex-col min-w-0">
										<div className="flex items-center gap-1.5">
											<span className="font-mono text-xs text-foreground font-semibold">
												/{utility.command}
											</span>
											<span className="text-xs text-foreground/80">· {utility.name}</span>
										</div>
										<span className="text-[11px] text-muted-foreground truncate leading-tight">
											{utility.description}
										</span>
									</div>
								</div>
								<Badge variant="secondary" className="text-[10px] uppercase font-mono shrink-0 ml-2">
									Action
								</Badge>
							</button>
						);
					})}
				</div>
			</ScrollArea>
		</div>
	);
}
