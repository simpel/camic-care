"use client";

import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Card } from "@repo/ui/shadcn/components/ui/card";
import { BookOpen, CheckCircle2, Compass, Loader2, Play, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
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
	/** Populated from `TechniqueImage` since the search query joins it. Before
	 * that join existed nothing ever set this, so every card fell through to a
	 * hardcoded stock photo below. */
	imageUrl?: string;
	url?: string;
	/** Consumer-facing one-liner, preferred over `description` (which is the
	 * clinical summary) when present. */
	tagline?: string;
	/** How long the exercise runs. Shown because it's the thing most likely to
	 * decide whether someone taps now or never. */
	durationMinutesMin?: number;
	durationMinutesMax?: number;
};

type TechniqueSearchOutput = {
	results?: TechniqueResult[];
	/** The sentence the model wrote about what's going on, carried into
	 * whichever session gets started from this card (see `techniques_search`
	 * in packages/ai/src/chat/tools.ts). */
	sessionContext?: string | null;
	/** The general-session option every search card carries, whether or not
	 * anything matched. Absent on a card persisted before this existed — those
	 * render their matches and no general option, which is what they showed at
	 * the time. */
	generic?: { title?: string } | null;
	/** The `TechniqueOffer` this card is, posted back with whichever option gets
	 * tapped. Absent on cards persisted before offers existed. */
	offerId?: string | null;
};

type SingleTechniqueOutput = TechniqueResult & {
	error?: string;
	sessionContext?: string | null;
};

const FALLBACK_IMAGES: Record<string, string> = {
	breathing: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&auto=format&fit=crop&q=80",
	grounding: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=600&auto=format&fit=crop&q=80",
	cbt: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=600&auto=format&fit=crop&q=80",
	mindfulness: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&auto=format&fit=crop&q=80",
};

/** "About 5 minutes" / "10-25 minutes". Shown on the tile because the time an
 * exercise takes is the thing most likely to decide whether someone taps it now
 * or never gets round to it. Silent when the facets are absent, which is the
 * case for any card persisted before they existed. */
function formatDuration(tech: TechniqueResult): string | null {
	const { durationMinutesMin: min, durationMinutesMax: max } = tech;
	if (min === undefined || max === undefined) return null;
	return min === max ? `About ${min} minutes` : `${min}-${max} minutes`;
}

function getTechniqueImage(tech: TechniqueResult): string {
	if (tech.imageUrl) return tech.imageUrl;
	for (const key of Object.keys(FALLBACK_IMAGES)) {
		if (tech.slug.includes(key)) return FALLBACK_IMAGES[key]!;
	}
	return FALLBACK_IMAGES.mindfulness!;
}

/** A server-placed offer, written straight into the stream as a `data-offer`
 * part rather than produced by a tool call — see apps/web/app/api/chat/route.ts
 * for why delivery stopped being a model behaviour. One technique, because the
 * policy draws one arm, plus the general-session option the card has always
 * carried alongside its matches. */
type OfferOutput = {
	offerId?: string | null;
	technique?: TechniqueResult | null;
	genericTitle?: string | null;
};

/**
 * Renders technique search & details as a visual grid of cards (no heading
 * block) — and the general-session option alongside them.
 *
 * Draws two things that arrive by different routes and are deliberately not
 * two components. A search someone asked for comes back as a tool result with
 * a list of matches; an unprompted offer is written by the server as a
 * `data-offer` part with a single technique. A card is chosen by what the data
 * *is* rather than by what produced it (see `card-registry.ts`), and to a
 * reader both are the same thing: some techniques, and a way to start one.
 *
 * The one visible difference is the decline control, and it is a real
 * distinction rather than an oversight: "not for me" is an answer to being
 * offered something. It has no meaning on a search someone asked for, and
 * recording one would put two different events in the same column.
 *
 * This card is where a practice session begins. Every start button here posts
 * to `POST /api/chat/sessions` via `onStartSession`; no model tool can open a
 * session (see packages/ai/src/chat/tools.ts), so a tap on this grid is the
 * only thing that does. That's also why an offer with no match still draws a
 * card: "nothing fits" used to be a dead end, and it is the one case where the
 * general-session option is the whole offer.
 */
export function TechniqueCard({
	part,
	mode = "panel",
	onStartSession,
	sessionStartPending = false,
	onDismissOffer,
}: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<
		TechniqueSearchOutput | SingleTechniqueOutput | OfferOutput
	>(part);
	/** Which button was tapped, so the spinner sits in that one rather than
	 * every start button on the card (apps/web/AGENTS.md's save-state rules). */
	const [startingKey, setStartingKey] = useState<string | null>(null);
	/** Local, optimistic — the write itself is fire-and-forget (see
	 * `onDismissOffer`'s doc comment on `ChatCardProps`), so there's nothing
	 * to wait on here. Doesn't disable the start buttons below it: someone who
	 * dismisses and then taps "Start session" anyway just overwrites the same
	 * offer's outcome, the same way `resolveTechniqueOffer` already lets a
	 * `started` call land on a `pending` row. */
	const [dismissed, setDismissed] = useState(false);
	// Cleared as soon as the caller says nothing is in flight. Without this the
	// tapped button would keep its spinner armed and light up again the next
	// time the buttons go inactive for an unrelated reason (a later turn
	// streaming), pointing at a request that finished long ago.
	useEffect(() => {
		if (!sessionStartPending) setStartingKey(null);
	}, [sessionStartPending]);

	const tool = toolNameFromPart(part);
	const component = "TechniqueCard";

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking technique details…" tool={tool} component={component} />;

	// Three shapes, each from a distinct producer and none of them historical:
	// a server-placed offer (`data-offer`, one technique), a search someone
	// asked for (`techniques_search`, a list), and one technique looked up by
	// slug (`techniques_get`). The legacy bare-array shape is gone with the
	// table that fed it.
	const isOffer = part.type === "data-offer";
	const offerOutput = isOffer ? ((output ?? {}) as OfferOutput) : null;
	const searchOutput = isOffer ? null : ((output ?? {}) as TechniqueSearchOutput);
	const singleOutput = isOffer ? undefined : (output as SingleTechniqueOutput | undefined);

	const techniques: TechniqueResult[] = offerOutput
		? offerOutput.technique
			? [offerOutput.technique]
			: []
		: Array.isArray(searchOutput?.results)
			? searchOutput.results
			: singleOutput?.slug && !singleOutput.error
				? [singleOutput]
				: [];

	// Only a search carries one. An offer's session opens on the brief composed
	// at creation from the actual topic window (`scheduleSessionContextBrief`),
	// which is a better bridge than a sentence written onto a card — it reads
	// the conversation rather than summarising it in advance.
	const sessionContext = searchOutput?.sessionContext ?? null;
	const offerId = offerOutput?.offerId ?? null;
	const genericTitle = offerOutput
		? (offerOutput.genericTitle?.trim() ?? null)
		: (searchOutput?.generic?.title?.trim() ?? null);
	const canStart = Boolean(onStartSession);

	function startSession(key: string, request: Parameters<NonNullable<typeof onStartSession>>[0]) {
		if (!onStartSession || sessionStartPending) return;
		setStartingKey(key);
		onStartSession(request);
	}

	function dismissOffer() {
		if (!offerId || !onDismissOffer || dismissed) return;
		setDismissed(true);
		onDismissOffer(offerId);
	}

	/** "Not for me" — the whole offer's decline, not any one technique's, so it
	 * sits above the grid rather than on a card. Absent whenever a start
	 * button would be too: no offer to resolve (an old card, or a bare
	 * `techniques_get` result with no `offerId`) or no handler wired
	 * (`ThreadHistoryView`'s read-only transcript). */
	const dismissRow =
		offerId && onDismissOffer ? (
			<div className="flex justify-end">
				{dismissed ? (
					<span className="flex items-center gap-1.5 text-xs text-muted-foreground">
						<CheckCircle2 className="size-3.5" aria-hidden />
						Dismissed
					</span>
				) : (
					<Button
						variant="ghost"
						size="xs"
						className="text-xs text-muted-foreground"
						onClick={dismissOffer}
					>
						<X className="size-3.5" />
						Not for me
					</Button>
				)}
			</div>
		) : null;

	/** The general-session tile: same shape as a technique's, no image and no
	 * "read more" — there's no catalogue page behind it to read. */
	const genericCard =
		genericTitle && canStart ? (
			<Card key="__generic" className="justify-between gap-0 p-3.5 transition-all duration-300">
				<div className="flex flex-col gap-1 pt-1">
					<h4 className="flex items-center gap-2 text-sm font-semibold leading-snug text-foreground">
						<Compass className="size-4 shrink-0 text-muted-foreground" aria-hidden />
						{genericTitle}
					</h4>
					<p className="text-xs leading-relaxed text-muted-foreground">
						{techniques.length === 0
							? "Nothing in the catalogue matches this — a general session works through it directly."
							: "Or work through it directly, without a set technique."}
					</p>
				</div>
				<div className="flex items-center justify-end pt-3">
					<Button
						variant={techniques.length === 0 ? "default" : "outline"}
						size="sm"
						className="text-xs"
						disabled={sessionStartPending}
						onClick={() =>
							startSession("__generic", {
								title: genericTitle,
								context: sessionContext,
								offerId,
							})
						}
					>
						{startingKey === "__generic" && sessionStartPending ? (
							<Loader2 className="size-3.5 animate-spin" />
						) : (
							<Play className="size-3.5" />
						)}
						Start general session
					</Button>
				</div>
			</Card>
		) : null;

	if (techniques.length === 0) {
		if (!genericCard) {
			const content = (
				<ChatCard.Empty tool={tool} component={component}>
					No matching techniques found.
				</ChatCard.Empty>
			);
			return mode === "content" ? content : <ChatCard tool={tool} component={component}>{content}</ChatCard>;
		}
		return (
			<div className="flex flex-col gap-1.5">
				{dismissRow}
				<div
					data-tool={tool}
					data-component={component}
					className="grid grid-cols-1 gap-3.5 py-1 sm:grid-cols-2"
				>
					{genericCard}
				</div>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-1.5">
			{dismissRow}
			<div
				data-tool={tool}
				data-component={component}
				className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 py-1"
			>
				{techniques.map((tech) => {
					const techName = tech.name ?? tech.title ?? "Technique";
					// Tagline first: it's the consumer-facing line, where `description`
					// is the clinical one written for the catalogue.
					const techDesc = tech.tagline ?? tech.description ?? tech.summary ?? "";
					const techDuration = formatDuration(tech);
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
									{techDuration && (
										<p className="text-[11px] text-muted-foreground/80">{techDuration}</p>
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
								{canStart && (
									<Button
										variant="default"
										size="sm"
										className="text-xs"
										disabled={sessionStartPending}
										onClick={() =>
											startSession(tech.slug, {
												techniqueSlug: tech.slug,
												context: sessionContext,
												offerId,
											})
										}
									>
										{startingKey === tech.slug && sessionStartPending ? (
											<Loader2 className="size-3.5 animate-spin" />
										) : (
											<Play className="size-3.5" />
										)}
										Start session
									</Button>
								)}
							</div>
						</Card>
					);
				})}
				{/* Last tile rather than a separate row: it's one of the options,
				    not an afterthought under them. */}
				{genericCard}
			</div>
		</div>
	);
}
