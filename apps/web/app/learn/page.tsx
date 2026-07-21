import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
	title: "Learn",
	description:
		"How Therapy's insight features work, in plain language — what they read, how they're computed, and what they can't tell you.",
};

const ARTICLES = [
	{
		slug: "themes-and-topics",
		kind: "Insight",
		title: "Themes & topics",
		tagline:
			"How recurring themes get pulled out of your saved session summaries, and why the same thread showing up again and again is worth noticing.",
	},
	{
		slug: "emotional-trajectory",
		kind: "Insight",
		title: "Emotional trajectory",
		tagline:
			"Tone-over-time, read alongside your 1–5 mood check-ins, to show whether things are trending up, down, or holding steady.",
	},
	{
		slug: "technique-effectiveness",
		kind: "Insight",
		title: "Technique effectiveness",
		tagline:
			"Which techniques tend to line up with a better mood in the 48 hours after — and an honest look at how much data that actually takes.",
	},
	{
		slug: "mood-patterns",
		kind: "Insight",
		title: "Mood patterns",
		tagline:
			"Weekday and time-of-day patterns in your check-ins, plus a gentle heads-up if your mood looks like it's been sliding.",
	},
	{
		slug: "triggers-and-goals",
		kind: "Insight",
		title: "Triggers & goals",
		tagline:
			"The situations that keep coming up, and the goals you've stated in your own words — surfaced back to you over time.",
	},
	{
		slug: "progress-reports",
		kind: "Report",
		title: "Progress reports",
		tagline:
			"The emailed narrative summary that ties everything together — what's in it, how often it arrives, and how to turn it off.",
	},
] as const;

export default function LearnIndexPage() {
	return (
		<div className="flex flex-col gap-10">
			<div className="flex flex-col gap-4">
				<h1 className="text-4xl font-semibold text-balance sm:text-5xl">
					Learn how Therapy&rsquo;s insights work
				</h1>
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
							{article.kind}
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
