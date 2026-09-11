"use client";

import { Sparkles, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";

type SkillCompleteOutput = {
	completed?: boolean;
	techniqueSlug?: string | null;
	outcomeSummary?: string | null;
	distressDrop?: number | null;
	milestone?: string | null;
	error?: string;
};

export function SkillCompletedCard({ part }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<SkillCompleteOutput>(part);
	const tool = toolNameFromPart(part) ?? "skill_complete";

	if (pending) {
		return (
			<ChatCardPending
				label="Wrapping up skill practice…"
				tool={tool}
				component="SkillCompletedCard"
			/>
		);
	}

	if (failed || output?.error) {
		return (
			<ChatCard tool={tool} component="SkillCompletedCard">
				<ChatCard.Body tool={tool} component="SkillCompletedCard">
					<p className="text-xs text-destructive">{output?.error ?? "Failed to wrap up practice."}</p>
				</ChatCard.Body>
			</ChatCard>
		);
	}

	const milestone = output?.milestone ?? "Practice Complete";
	const techniqueSlug = output?.techniqueSlug;
	const distressDrop = output?.distressDrop;
	const outcomeSummary = output?.outcomeSummary;

	return (
		<ChatCard tool={tool} component="SkillCompletedCard">
			<ChatCard.Body tool={tool} component="SkillCompletedCard">
				<div className="flex flex-col gap-2.5 py-1">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div className="flex items-center gap-2">
							<div className="flex size-6 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
								<Sparkles className="size-3.5" />
							</div>
							<div className="flex items-center gap-2">
								<span className="text-sm font-semibold text-foreground">
									{milestone}
								</span>
								{distressDrop != null && distressDrop > 0 && (
									<Badge variant="outline" className="text-xs font-normal border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5">
										↓ {distressDrop} distress
									</Badge>
								)}
							</div>
						</div>

						{techniqueSlug && (
							<Button
								variant="outline"
								size="sm"
								className="text-xs gap-1.5 h-7"
								render={<Link href={`/library/techniques/${techniqueSlug}`} />}
								nativeButton={false}
							>
								<ExternalLink className="size-3" />
								Technique Guide
							</Button>
						)}
					</div>

					{outcomeSummary ? (
						<p className="text-xs text-muted-foreground leading-relaxed pl-8">
							&ldquo;{outcomeSummary}&rdquo;
						</p>
					) : null}
				</div>
			</ChatCard.Body>
		</ChatCard>
	);
}
