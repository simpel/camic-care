"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Article } from "@/lib/learn";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const PREVIEW_COUNT = 3;

export function LearnArticlesGrid({ articles }: { articles: Article[] }) {
	const [expanded, setExpanded] = useState(false);

	const visible = expanded ? articles : articles.slice(0, PREVIEW_COUNT);
	const hasMore = articles.length > PREVIEW_COUNT;

	return (
		<div className="flex flex-col gap-6">
			<div className="grid grid-cols-1 border-t border-l border-foreground/20 sm:grid-cols-3">
				{visible.map((article) => (
					<Link
						key={article.slug}
						href={`/learn/${article.slug}`}
						className="group flex flex-col justify-between gap-4 border-r border-b border-foreground/20 p-5"
					>
						<Badge variant="secondary" className="self-start">
							{article.category}
						</Badge>
						<div className="flex min-w-0 flex-col gap-1.5">
							<div className="flex items-start justify-between gap-1.5">
								<h3 className="min-w-0 font-medium text-balance group-hover:underline">
									{article.title}
								</h3>
								<ChevronRight
									className="size-5 shrink-0 text-muted-foreground group-hover:text-foreground"
									aria-hidden
								/>
							</div>
							<p className="text-sm text-muted-foreground text-balance">
								{article.tagline}
							</p>
						</div>
					</Link>
				))}
			</div>

			{hasMore && !expanded && (
				<Button
					type="button"
					variant="outline"
					onClick={() => setExpanded(true)}
					className="self-start"
				>
					View more
				</Button>
			)}
		</div>
	);
}
