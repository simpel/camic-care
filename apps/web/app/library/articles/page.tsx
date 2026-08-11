import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import { getArticleImagesBySlug, getArticles, type ArticleImageRow } from "@repo/db/queries";
import type { Article } from "@repo/db";
import { APP_NAME } from "@/lib/app-name";
import { publicPageMetadata } from "@/lib/metadata";
import { ArticleThumbnail } from "@/src/features/articles/article-thumbnail";

export const metadata: Metadata = publicPageMetadata({
	title: "Articles",
	description:
		"Practical guides to what you're going through — panic, spiralling thoughts, low motivation, harsh self-talk — and a plain-language look at how Camic Health's insights work.",
	path: "/library/articles",
});

function ArticleCard({ article, image }: { article: Article; image: ArticleImageRow | undefined }) {
	return (
		<Link
			href={`/library/articles/${article.slug}`}
			className="group flex flex-col gap-3"
		>
			<ArticleThumbnail title={article.title} image={image} />
			<div className="flex flex-col gap-2">
				<span className="font-heading text-xs font-normal text-muted-foreground">
					{article.category} · {article.readMinutes} min read
				</span>
				<h3 className="text-lg leading-snug font-medium text-balance group-hover:underline">
					{article.title}
				</h3>
				<p className="text-sm text-muted-foreground text-balance">
					{article.hook}
				</p>
			</div>
		</Link>
	);
}

export default async function ArticlesIndexPage() {
	const [articles, imagesBySlug] = await Promise.all([getArticles(), getArticleImagesBySlug()]);
	const guides = articles.filter((a) => a.category === "Guide");
	const insightArticles = articles.filter((a) => a.category !== "Guide");
	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "CollectionPage",
		name: `Articles — ${APP_NAME}`,
		description:
			"Practical mental-health guides and plain-language explanations of how Camic Health's insights work.",
		hasPart: articles.map((a) => ({
			"@type": "Article",
			headline: a.title,
			abstract: a.tagline,
			url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/library/articles/${a.slug}`,
		})),
	};

	return (
		<div className="flex flex-col gap-16">
			<script
				type="application/ld+json"
				// Static, first-party content — no user input. `<` still escaped
				// so a stray sequence can't break out of the tag.
				dangerouslySetInnerHTML={{
					__html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
				}}
			/>

			<div className="flex flex-col gap-4">
				<Heading as="h1" size="h1">
					Articles
				</Heading>
				<p className="max-w-xl text-lg text-muted-foreground text-balance">
					Short, practical reads on what you might be going through — and how
					to work with it. No sign-up needed to read any of them; when
					you&rsquo;re ready, every guide opens straight into a technique you
					can talk through.
				</p>
			</div>

			<section className="flex flex-col gap-8">
				<div className="flex flex-col gap-2">
					<Heading as="h2" size="h3">
						Guides
					</Heading>
					<p className="max-w-xl text-muted-foreground text-balance">
						Start here. Each one meets a specific, common struggle and points
						you to the techniques that help.
					</p>
				</div>
				<div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
					{guides.map((article) => (
						<ArticleCard key={article.slug} article={article} image={imagesBySlug.get(article.slug)} />
					))}
				</div>
				<Link
					href="/library/techniques"
					className="group inline-flex items-center gap-1.5 font-medium text-accent-foreground"
				>
					Browse the full technique library
					<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
				</Link>
			</section>

			<section className="flex flex-col gap-8">
				<div className="flex flex-col gap-2">
					<Heading as="h2" size="h3">
						How the insights work
					</Heading>
					<p className="max-w-xl text-muted-foreground text-balance">
						Every insight {APP_NAME} shows you is built from something you
						already shared. Here&rsquo;s what each one reads, how it&rsquo;s
						computed, and where its limits are.
					</p>
				</div>
				<div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
					{insightArticles.map((article) => (
						<ArticleCard key={article.slug} article={article} image={imagesBySlug.get(article.slug)} />
					))}
				</div>
			</section>
		</div>
	);
}
