"use client";

import { X, BookOpen } from "lucide-react";
import Link from "next/link";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/shadcn/components/ui/avatar";
import { findSkill } from "./skills-registry";

export function ActiveSkillBanner({
	techniqueSlug,
	onDismiss,
}: {
	techniqueSlug: string;
	onDismiss: () => void;
}) {
	const skill = findSkill(techniqueSlug);
	if (!skill) return null;

	const initials = skill.name
		.split(" ")
		.map((w) => w[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();

	return (
		<div className="mb-2 flex animate-in fade-in-0 slide-in-from-bottom-1 items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs duration-300">
			<div className="flex items-center gap-2.5 min-w-0">
				<Avatar size="sm" className="size-6 ring-1 ring-primary/30">
					<AvatarImage src={skill.defaultImage} alt={skill.name} className="object-cover" />
					<AvatarFallback className="text-[10px] font-semibold bg-primary/10 text-primary">
						{initials}
					</AvatarFallback>
				</Avatar>
				<div className="flex items-center gap-1.5 min-w-0">
					<span className="font-semibold text-foreground truncate">{skill.name}</span>
					<Badge variant="outline" className="text-[10px] uppercase font-mono px-1 py-0 border-primary/30 text-primary">
						{skill.school}
					</Badge>
					<span className="text-muted-foreground hidden sm:inline truncate">· {skill.tagline}</span>
				</div>
			</div>

			<div className="flex items-center gap-1.5 shrink-0">
				<Button
					variant="ghost"
					size="xs"
					className="h-6 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
					render={<Link href={`/library/techniques/${skill.slug}`} target="_blank" />}
					nativeButton={false}
				>
					<BookOpen className="size-3" />
					Guide
				</Button>
				<Button
					variant="ghost"
					size="xs"
					className="h-6 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
					onClick={onDismiss}
					title="End or pause this skill practice"
				>
					<X className="size-3" />
					Wrap up
				</Button>
			</div>
		</div>
	);
}
