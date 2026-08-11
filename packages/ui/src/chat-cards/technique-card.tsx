"use client";

import { Button } from "@repo/ui/shadcn/components/ui/button";
import { BookOpen, Play } from "lucide-react";
import Link from "next/link";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	type ChatCardProps,
} from "./chat-card";

type TechniqueResult = {
	name?: string;
	title?: string;
	slug: string;
	description?: string;
	summary?: string;
	url?: string;
};

type TechniqueSearchOutput = {
	results?: TechniqueResult[];
};

type SingleTechniqueOutput = TechniqueResult & {
	error?: string;
};

/**
 * Prototype card component for `techniques_search` and `techniques_get` (#133).
 * Renders technique title, short description, secondary "Read more" link,
 * and primary "Start session" action button.
 */
export function TechniqueCard({ part, mode = "panel", onAction }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<
		TechniqueSearchOutput | SingleTechniqueOutput
	>(part);

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking technique details…" />;

	// Handle both single technique object and array results from search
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
			<>
				<ChatCard.Header title="Techniques" />
				<ChatCard.Empty>No matching techniques found.</ChatCard.Empty>
			</>
		);
		return mode === "content" ? content : <ChatCard>{content}</ChatCard>;
	}

	const content = (
		<>
			<ChatCard.Header
				title={
					techniques.length === 1
						? (techniques[0]?.name ?? techniques[0]?.title ?? "Technique")
						: "Suggested Techniques"
				}
				meta={techniques.length > 1 ? `${techniques.length}` : undefined}
			/>
			<ChatCard.Body>
				<div className="flex flex-col gap-3">
					{techniques.map((tech) => {
						const techName = tech.name ?? tech.title ?? "Technique";
						const techDesc = tech.description ?? tech.summary ?? "";
						const techUrl = tech.url ?? `/library/techniques/${tech.slug}`;

						return (
							<div
								key={tech.slug}
								className="group flex flex-col gap-2 rounded-xl border border-border/50 bg-background/50 p-3 transition-colors duration-300 hover:border-primary/50 hover:bg-muted/50"
							>
								<div className="flex flex-col gap-1">
									<h4 className="text-sm font-medium leading-none">{techName}</h4>
									{techDesc && (
										<p className="text-xs text-muted-foreground line-clamp-2">
											{techDesc}
										</p>
									)}
								</div>

								<div className="flex flex-wrap items-center justify-end gap-2 pt-1">
									<Button
										variant="outline"
										size="sm"
										render={<Link href={techUrl} target="_blank" />}
										nativeButton={false}
									>
										<BookOpen  />
										Read more
									</Button>
									<Button
										variant="default"
										size="sm"
										onClick={() => onAction?.(`Let's practice ${techName}`)}
									>
										<Play />
										Start session
									</Button>
								</div>
							</div>
						);
					})}
				</div>
			</ChatCard.Body>
		</>
	);

	if (mode === "content") return content;
	return <ChatCard>{content}</ChatCard>;
}
