import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { PAID_PLAN_NAME } from "@/lib/pricing";

/**
 * THE single presentation of a paid-only surface for a free user: plausible
 * dummy content behind a gradient scrim, with a lock, one sentence of
 * explanation, and one CTA. Every locked panel on /you and /you/insights
 * renders through this, so the pattern can't drift panel to panel.
 *
 * Two structural details worth keeping:
 *
 * 1. **The dummy content is the absolutely-positioned layer and the message
 *    sits in normal flow** — not the other way round. Card is
 *    `overflow-hidden`, so making the message the absolute layer means the
 *    panel sizes itself to the dummy content and crops whatever the message
 *    needs beyond it; that bug shipped once already (a clipped lock icon and
 *    a half-cut CTA button). This way the panel is always exactly as tall as
 *    the real message.
 * 2. **The header stays outside the scrimmed box**, so its text never sits
 *    behind the gradient and collide with the centered message.
 *
 * Deliberately a plain server component: rendering a locked panel must never
 * touch the insights engine, an LLM, or the paid data it's standing in for.
 * The `preview` a caller passes is invented, never fetched.
 */
export function PaidLock({
	eyebrow,
	title,
	message,
	preview,
	ctaLabel = `Upgrade to ${PAID_PLAN_NAME}`,
}: {
	eyebrow: string;
	title: string;
	message: string;
	/** Invented placeholder content — never real user data. */
	preview: React.ReactNode;
	ctaLabel?: string;
}) {
	return (
		<Card>
			<CardHeader>
				<CardDescription>{eyebrow}</CardDescription>
				<CardTitle className="text-xl">{title}</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col">
				{/* Dummy band, then the message below it — both in normal flow.
				    Nothing here is absolutely positioned except the gradient
				    itself, which is what keeps the dummy data actually visible
				    (an absolute message layer washed it out entirely) and makes
				    clipping structurally impossible. */}
				<div className="relative h-28 overflow-hidden">
					<div aria-hidden className="select-none blur-[2px]">
						{preview}
					</div>
					<div
						aria-hidden
						className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-background/55 to-background"
					/>
				</div>
				{/* Pulled up into the faded tail of the gradient so the message
				    reads as sitting *over* the data, not beneath a divider. */}
				<div className="relative -mt-10 flex flex-col items-center gap-3 text-center">
					<Lock className="size-5 text-muted-foreground" aria-hidden />
					<p className="max-w-xs text-sm text-balance">{message}</p>
					<Button size="sm" render={<Link href="/pricing" />} nativeButton={false}>
						{ctaLabel}
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}

/** Fake "recent rows" placeholder — the shape of a list, no content. */
export function DummyRows({ rows = 4 }: { rows?: number }) {
	return (
		<div className="flex flex-col gap-4">
			{Array.from({ length: rows }, (_, i) => (
				<div key={i} className="flex items-baseline justify-between gap-4">
					<div className="h-3 w-1/2 bg-foreground/15" />
					<div className="h-3 w-12 bg-foreground/15" />
				</div>
			))}
		</div>
	);
}

/** Fake trend readout — a big value plus a supporting line, matching the
 * shape of the real mood-trend panel it stands in for. */
export function DummyTrend() {
	return (
		<div className="flex flex-col gap-2">
			<div className="h-8 w-40 bg-foreground/20" />
			<div className="h-3 w-28 bg-foreground/15" />
			<div className="mt-2 h-3 w-full bg-foreground/15" />
			<div className="h-3 w-2/3 bg-foreground/15" />
		</div>
	);
}
