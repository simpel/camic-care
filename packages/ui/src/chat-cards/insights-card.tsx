"use client";

import type {
	EffectivenessInsight,
	InsightKind,
	PatternsInsight,
	ThemesInsight,
} from "@repo/ai/insights";
import NumberFlow from "@number-flow/react";
import { formatTagLabel } from "@repo/db/constants";
import { ChatCard, ChatCardPending, readToolOutput, type ChatCardProps } from "./chat-card";

/** Mirrors `insights_get`'s output (packages/ai/src/chat/tools.ts): one kind
 * per call, either an empty result or a cached payload. */
type InsightsGetOutput =
	| { kind: InsightKind; empty: true }
	| { kind: "themes"; empty: false; payload: ThemesInsight; stale?: boolean }
	| { kind: "effectiveness"; empty: false; payload: EffectivenessInsight; stale?: boolean }
	| { kind: "patterns"; empty: false; payload: PatternsInsight; stale?: boolean };

const KIND_TITLE: Record<InsightKind, string> = {
	themes: "Themes & trajectory",
	effectiveness: "What's been working",
	patterns: "Your patterns",
};

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ThemesBody({ payload }: { payload: ThemesInsight }) {
	if (payload.themes.length === 0) {
		return <ChatCard.Empty>Not enough history yet to pull out themes.</ChatCard.Empty>;
	}
	return (
		<ChatCard.Body>
			{payload.themes.map((theme) => (
				<div
					key={theme.label}
					className="group flex flex-col gap-0.5 rounded-lg border border-transparent bg-transparent p-2 transition-colors duration-300 hover:border-border/50 hover:bg-background/50"
				>
					<span className="font-medium">{theme.label}</span>
					<span className="text-xs text-muted-foreground">{theme.description}</span>
				</div>
			))}
		</ChatCard.Body>
	);
}

function EffectivenessBody({ payload }: { payload: EffectivenessInsight }) {
	if (payload.techniques.length === 0) {
		return <ChatCard.Empty>Not enough technique history yet to compare.</ChatCard.Empty>;
	}
	return (
		<ChatCard.Body>
			{payload.techniques.map((technique) => (
				<div
					key={technique.slug}
					className="group flex items-baseline justify-between gap-3 rounded-lg border border-transparent bg-transparent p-2 transition-colors duration-300 hover:border-border/50 hover:bg-background/50"
				>
					<span className="font-medium">{technique.name}</span>
					<span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
						{technique.delta === null ? (
							"not enough data"
						) : (
							<>
								{technique.delta > 0 && "+"}
								<NumberFlow value={technique.delta} />
							</>
						)}
						{technique.lowConfidence ? " · low confidence" : ""}
					</span>
				</div>
			))}
		</ChatCard.Body>
	);
}

function PatternsBody({ payload }: { payload: PatternsInsight }) {
	const bestDay = [...payload.weekday].sort((a, b) => b.avgRating - a.avgRating)[0];
	const hasAnything =
		payload.weekday.length > 0 ||
		payload.triggers.length > 0 ||
		payload.tagCorrelations.length > 0 ||
		payload.earlyWarning?.active === true;

	if (!hasAnything) {
		return <ChatCard.Empty>Not enough check-ins yet to see a pattern.</ChatCard.Empty>;
	}

	return (
		<ChatCard.Body>
			{payload.earlyWarning?.active ? <p>{payload.earlyWarning.message}</p> : null}
			{bestDay ? (
				<div className="flex items-center gap-1 text-xs text-muted-foreground">
					<span>Best day: {WEEKDAY_NAMES[bestDay.weekday] ?? "—"} (</span>
					<NumberFlow value={bestDay.avgRating} />
					<span>)</span>
				</div>
			) : null}
			{payload.triggers.length > 0 ? (
				<p className="text-xs text-muted-foreground">
					Triggers: {payload.triggers.map((trigger) => trigger.label).join(" · ")}
				</p>
			) : null}
			{payload.tagCorrelations.length > 0 ? (
				<p className="text-xs text-muted-foreground">
					Tags:{" "}
					{payload.tagCorrelations
						.map((correlation) => `${formatTagLabel(correlation.tag)} ${correlation.avgRating}`)
						.join(" · ")}
				</p>
			) : null}
		</ChatCard.Body>
	);
}

/** Renders `insights_get` — one component for the tool, switching on the
 * `kind` its result carries rather than one component per kind, so the
 * name → component dispatch in `./index.ts` stays one-to-one (#116). `mode`
 * picks the shell (#122): see `ChatCardProps`. */
export function InsightsCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<InsightsGetOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Looking at your insights…" />;
	if (!output) return null;

	const content = (
		<>
			<ChatCard.Header
				title={KIND_TITLE[output.kind] ?? "Insights"}
				meta={!output.empty && output.stale ? "May be out of date" : undefined}
			/>
			{output.empty ? (
				<ChatCard.Empty>Not enough history yet for this one.</ChatCard.Empty>
			) : output.kind === "themes" ? (
				<ThemesBody payload={output.payload} />
			) : output.kind === "effectiveness" ? (
				<EffectivenessBody payload={output.payload} />
			) : (
				<PatternsBody payload={output.payload} />
			)}
		</>
	);

	if (mode === "content") return content;
	return <ChatCard>{content}</ChatCard>;
}
