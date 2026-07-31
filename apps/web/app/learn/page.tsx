import Link from "next/link";
import type { Metadata } from "next";
import { Heading } from "@repo/ui/components/heading";
import { ARTICLES } from "@/lib/learn";
import { publicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = publicPageMetadata({
	title: "Learn",
	description:
		"How Camic Health's insight features work, in plain language — what they read, how they're computed, and what they can't tell you.",
	path: "/learn",
});

export default function LearnIndexPage() {
	return (
		<div className="flex flex-col gap-10">
			<div className="flex flex-col gap-4">
				<Heading as="h1" size="h1">
					Learn how Camic Health&rsquo;s insights work
				</Heading>
				<p className="max-w-xl text-lg text-muted-foreground text-balance">
					Every insight in your dashboard is built from something you already
					shared &mdash; a session summary, a mood check-in. Here&rsquo;s what
					each one reads, how it&rsquo;s computed, and where its limits are.
				</p>
			</div>

			<div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
				{ARTICLES.map((article) => (
					<Link
						key={article.slug}
						href={`/learn/${article.slug}`}
						className="group flex flex-col gap-1.5"
					>
						<span className="font-heading text-xs font-normal text-muted-foreground">
							{article.category}
						</span>
						<h2 className="text-lg leading-snug font-medium text-balance group-hover:underline">
							{article.title}
						</h2>
						<p className="text-sm text-muted-foreground text-balance">
							{article.tagline}
						</p>
					</Link>
				))}
			</div>
		</div>
	);
}
