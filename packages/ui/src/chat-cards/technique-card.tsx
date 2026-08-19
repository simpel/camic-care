"use client";

import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Card } from "@repo/ui/shadcn/components/ui/card";
import { BookOpen, Play } from "lucide-react";
import Link from "next/link";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";

type TechniqueResult = {
	name?: string;
	title?: string;
	slug: string;
	description?: string;
	summary?: string;
	imageUrl?: string;
	url?: string;
};

type TechniqueSearchOutput = {
	results?: TechniqueResult[];
};

type SingleTechniqueOutput = TechniqueResult & {
	error?: string;
};

const FALLBACK_IMAGES: Record<string, string> = {
	breathing: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&auto=format&fit=crop&q=80",
	grounding: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=600&auto=format&fit=crop&q=80",
	cbt: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=600&auto=format&fit=crop&q=80",
	mindfulness: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&auto=format&fit=crop&q=80",
};

function getTechniqueImage(tech: TechniqueResult): string {
	if (tech.imageUrl) return tech.imageUrl;
	for (const key of Object.keys(FALLBACK_IMAGES)) {
		if (tech.slug.includes(key)) return FALLBACK_IMAGES[key]!;
	}
	return FALLBACK_IMAGES.mindfulness!;
}

/** Renders technique search & details as a visual grid of cards (no heading block).
 */
export function TechniqueCard({ part, mode = "panel", onAction }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<
		TechniqueSearchOutput | SingleTechniqueOutput
	>(part);

	const tool = toolNameFromPart(part);
	const component = "TechniqueCard";

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking technique details…" tool={tool} component={component} />;

	const techniques: TechniqueResult[] = Array.isArray(
		(output as TechniqueSearchOutput)?.results
	)
		? (output as TechniqueSearchOutput).results!
		: (output as SingleTechniqueOutput)?.slug &&
				!(output as SingleTechniqueOutput)?.error
			? [output as SingleTechniqueOutput]
			: [];

	if (techniques.length === 0) {
		const content = (
			<ChatCard.Empty tool={tool} component={component}>
				No matching techniques found.
			</ChatCard.Empty>
		);
		return mode === "content" ? content : <ChatCard tool={tool} component={component}>{content}</ChatCard>;
	}

	return (
		<div
			data-tool={tool}
			data-component={component}
			className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 py-1"
		>
			{techniques.map((tech) => {
				const techName = tech.name ?? tech.title ?? "Technique";
				const techDesc = tech.description ?? tech.summary ?? "";
				const techUrl = tech.url ?? `/library/techniques/${tech.slug}`;
				const imgUrl = getTechniqueImage(tech);

				return (
					<Card
						key={tech.slug}
						className="justify-between gap-0 p-3.5 transition-all duration-300"
					>
						<div className="flex flex-col gap-2">
							{/* Technique Image Banner */}
							<div className="relative h-28 w-full overflow-hidden rounded-md bg-muted/40 border border-border/20">
								<img
									src={imgUrl}
									alt={techName}
									className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
								/>
							</div>

							<div className="flex flex-col gap-1 pt-1">
								<h4 className="text-sm font-semibold leading-snug text-foreground">{techName}</h4>
								{techDesc && (
									<p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
										{techDesc}
									</p>
								)}
							</div>
						</div>

						<div className="flex items-center justify-between gap-2 pt-3">
							<Button
								variant="outline"
								size="sm"
								className="text-xs"
								render={<Link href={techUrl} target="_blank" />}
								nativeButton={false}
							>
								<BookOpen className="size-3.5" />
								Read more
							</Button>
							<Button
								variant="default"
								size="sm"
								className="text-xs"
								onClick={() => onAction?.(`Let's practice ${techName}`)}
							>
								<Play className="size-3.5" />
								Start session
							</Button>
						</div>
					</Card>
				);
			})}
		</div>
	);
}
