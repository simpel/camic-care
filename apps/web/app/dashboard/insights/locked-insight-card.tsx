import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";

/**
 * Free-plan placeholder for one of the three insight cards: a blurred,
 * disabled preview of the kind of content the card would show, with a lock
 * icon and CTA overlaid. Deliberately a plain server-renderable component
 * (no client interactivity, no getInsight call) — the whole point is that
 * rendering the locked dashboard state never touches the insights engine
 * or an LLM for a free user.
 */
export function LockedInsightCard({
	title,
	description,
	preview,
}: {
	title: string;
	description: string;
	preview: React.ReactNode;
}) {
	return (
		<Card className="relative overflow-hidden">
			<CardHeader>
				<CardDescription>Insight</CardDescription>
				<CardTitle className="text-xl">{title}</CardTitle>
			</CardHeader>
			<CardContent>
				<div aria-hidden className="pointer-events-none select-none opacity-60 blur-[3px]">
					{preview}
				</div>
			</CardContent>
			<div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/85 p-6 text-center">
				<Lock className="size-6 text-muted-foreground" aria-hidden />
				<p className="max-w-xs text-sm text-balance">{description}</p>
				<Button size="sm" variant="outline" render={<Link href="/pricing" />} nativeButton={false}>
					Upgrade to unlock
				</Button>
			</div>
		</Card>
	);
}
