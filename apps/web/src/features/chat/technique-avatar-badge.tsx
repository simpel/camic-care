"use client";

import { BookOpen, ExternalLink, Sparkles } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/shadcn/components/ui/avatar";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { findSkill } from "./skills-registry";

export function TechniqueAvatarBadge({
	techniqueSlug,
	className,
}: {
	techniqueSlug: string;
	className?: string;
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
		<HoverCard>
			<HoverCardTrigger className="inline-flex cursor-pointer select-none">
				<div
					className={cn(
						"group/avatar-badge relative inline-flex items-center gap-1.5 rounded-full bg-secondary/80 py-0.5 pr-2.5 pl-0.5 border border-border/40 text-xs text-muted-foreground shadow-xs transition-colors hover:bg-secondary hover:text-foreground hover:border-border",
						className
					)}
					title={`${skill.name} (${skill.school})`}
				>
					<Avatar size="sm" className="size-5 ring-1 ring-primary/20">
						<AvatarImage src={skill.defaultImage} alt={skill.name} className="object-cover" />
						<AvatarFallback className="text-[9px] font-semibold bg-primary/10 text-primary">
							{initials}
						</AvatarFallback>
					</Avatar>
					<span className="text-[11px] font-medium tracking-tight truncate max-w-[120px]">
						{skill.name}
					</span>
					<Sparkles className="size-2.5 text-primary/70 shrink-0" aria-hidden />
				</div>
			</HoverCardTrigger>
			<HoverCardContent
				side="top"
				align="start"
				className="w-80 p-0 overflow-hidden border border-border/50 shadow-xl"
			>
				<div className="relative h-24 w-full bg-muted/30">
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src={skill.defaultImage}
						alt={skill.name}
						className="h-full w-full object-cover"
					/>
					<div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
					<div className="absolute bottom-2 left-3 right-3 flex items-center justify-between">
						<Badge variant="secondary" className="text-[10px] font-medium uppercase tracking-wider backdrop-blur-xs bg-background/80">
							{skill.school}
						</Badge>
						{skill.durationEstimate && (
							<span className="text-[10px] text-muted-foreground font-medium bg-background/80 px-2 py-0.5 rounded-full">
								{skill.durationEstimate}
							</span>
						)}
					</div>
				</div>

				<div className="p-3.5 flex flex-col gap-2">
					<div>
						<h4 className="text-sm font-semibold text-foreground leading-tight">
							{skill.name}
						</h4>
						<p className="text-xs text-muted-foreground mt-1 leading-relaxed">
							{skill.tagline || skill.description}
						</p>
					</div>

					<div className="pt-1 flex items-center justify-end">
						<Button
							variant="outline"
							size="sm"
							className="h-7 text-xs gap-1.5"
							render={<Link href={`/library/techniques/${skill.slug}`} target="_blank" />}
							nativeButton={false}
						>
							<BookOpen className="size-3" />
							Read guide
							<ExternalLink className="size-2.5 opacity-60" />
						</Button>
					</div>
				</div>
			</HoverCardContent>
		</HoverCard>
	);
}
