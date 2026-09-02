"use client";

import type { ComponentProps, ReactNode } from "react";
import type { UIMessage } from "ai";
import {
	Activity,
	AlertCircle,
	BookOpen,
	Brain,
	Check,
	ChevronDown,
	ClipboardCheck,
	CreditCard,
	Dumbbell,
	History,
	ListChecks,
	NotebookPen,
	Search,
	Sparkles,
	Target,
	TrendingUp,
	UserRound,
	UserRoundCheck,
	type LucideIcon,
} from "lucide-react";
import { findIntakeTopic } from "@repo/ai/chat/intake-topics";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Task, TaskContent, TaskItem, TaskItemFile, TaskTrigger } from "@repo/ui/components/ai-elements/task";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * A run of behind-the-scenes tool calls, drawn as one collapsible AI Elements
 * `Task` (#…): a muted one-line summary in the thread, and — expanded — one
 * item per call saying in plain words what that call actually did, read off
 * the call's own persisted `input`/`output`.
 *
 * This replaces a flat status line that could only ever name the tool
 * ("Saved to your profile"), which is not the same as describing the work.
 * The name alone can't say *which* topic was saved, what rating was recorded,
 * or what's still left to cover — `toolDetail` below can, because it reads the
 * result rather than a lookup table.
 *
 * Only tools with no richer renderer of their own reach this component. A tool
 * with a card (`./card-registry`) draws its own output, and the interactive
 * rows (present_choices, the mood scale, a session-start record) are handled in
 * `apps/web/src/features/chat/message-row.tsx` — see its `UI_TOOL_GROUPS`.
 */

// Friendly, non-technical summaries — mirrors the tool names in
// packages/ai/src/chat/tools.ts. Entries for card-intercepted tools
// (techniques_search, goals_list, billing_status, …) are kept deliberately:
// they cost nothing and are the fallback if a card is ever pulled from the
// registry. Anything missing falls back to a de-underscored raw name (see
// `humanizeToolName`), which is readable but not friendly.
const TOOL_STATUS_LABELS: Record<string, string> = {
	techniques_search: "Looked through techniques",
	techniques_get: "Checked a technique",
	sessions_history: "Checked your sessions",
	sessions_analyze: "Looked for patterns across your sessions",
	recall_conversation_summaries: "Recalled past conversations",
	checkins_save: "Saved a mood check-in",
	checkins_review: "Checked your mood history",
	save_conversation_summary: "Saved a summary of this conversation",
	goals_list: "Checked your goals",
	goals_manage: "Updated your goals",
	billing_status: "Checked billing status",
	profile_save: "Updated your profile details",
	intake_note_save: "Saved to your profile",
	intake_complete: "Wrapped up getting to know you",
	exercises_list: "Checked available exercises",
	exercise_present: "Prepared an interactive exercise",
	exercise_save: "Saved an exercise",
};

// Short forms naming each call inside an expanded run. Deliberately phrased as
// the action attempted rather than the action completed ("Saving a goal", not
// "Goal saved") — the same label heads a failed call, where a past-tense
// success would flatly contradict the error printed under it.
const TOOL_SHORT_LABELS: Record<string, string> = {
	techniques_search: "Searching techniques",
	techniques_get: "Looking up a technique",
	sessions_history: "Checking your sessions",
	sessions_analyze: "Checking for patterns",
	recall_conversation_summaries: "Recalling past conversations",
	checkins_save: "Saving a mood check-in",
	checkins_review: "Checking your mood history",
	save_conversation_summary: "Saving a summary",
	goals_list: "Checking your goals",
	goals_manage: "Updating a goal",
	billing_status: "Checking billing",
	profile_save: "Saving profile details",
	intake_note_save: "Saving a profile note",
	intake_complete: "Finishing the intro questions",
	exercises_list: "Checking the exercise catalog",
	exercise_present: "Preparing an exercise",
	exercise_save: "Saving an exercise",
};

const TOOL_ICONS: Record<string, LucideIcon> = {
	techniques_search: Search,
	techniques_get: BookOpen,
	sessions_history: History,
	sessions_analyze: TrendingUp,
	recall_conversation_summaries: Brain,
	checkins_save: ClipboardCheck,
	checkins_review: TrendingUp,
	save_conversation_summary: NotebookPen,
	goals_list: Target,
	goals_manage: Target,
	billing_status: CreditCard,
	profile_save: UserRound,
	intake_note_save: NotebookPen,
	intake_complete: UserRoundCheck,
	exercises_list: Dumbbell,
	exercise_present: Sparkles,
	exercise_save: Activity,
};

// Last-resort readable form for a tool with no entry above (a new tool added
// to packages/ai/src/chat/tools.ts, or an MCP-style `dynamic-tool` part):
// "intake_note_save" reads as "intake note save" rather than leaking the raw
// snake_case identifier into the thread.
function humanizeToolName(toolName: string): string {
	return toolName.replace(/[_-]+/g, " ").trim() || "a tool";
}

function toolStatusLabel(toolName: string): string {
	return TOOL_STATUS_LABELS[toolName] ?? `Used ${humanizeToolName(toolName)}`;
}

function toolShortLabel(toolName: string): string {
	const label = TOOL_SHORT_LABELS[toolName];
	if (label) return label;
	const name = humanizeToolName(toolName);
	return name.charAt(0).toUpperCase() + name.slice(1);
}

function toolStatusIcon(toolName: string): LucideIcon {
	return TOOL_ICONS[toolName] ?? Search;
}

/** Free text a person wrote (a note, a summary, an intake answer) shown back
 * to them — long enough to recognise, short enough not to reprint the whole
 * conversation inside a disclosure. */
function clamp(text: string, max = 160): string {
	const trimmed = text.trim();
	return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

const GOAL_STATUS_LABELS: Record<string, string> = {
	mentioned: "Just mentioned",
	progressing: "Making progress",
	achieved: "Achieved",
};

const TREND_LABELS: Record<string, string> = {
	up: "using techniques more than before",
	down: "using techniques less than before",
	steady: "steady with before",
	new: "nothing earlier to compare against",
};

const PROFILE_FIELD_LABELS: Record<string, string> = {
	name: "Name",
	birthYear: "Born",
	pronouns: "Pronouns",
	occupation: "Occupation",
};

/** What one call did, in the person's own terms: `lines` are plain sentences,
 * `chips` are short standalone values (tags, titles, exercise names) that read
 * better as a row of pills than inside a sentence. */
type ToolDetail = { lines: string[]; chips?: string[] };

/** What a failed call says, for every tool and every failure. The tool's own
 * name sits directly above it, which is the only detail worth having here —
 * anything more specific would have to come from the server's masked
 * `errorText`, and that is exactly what must not be rendered. */
const FAILED_CALL_MESSAGE = "That didn't go through.";

type ToolCallInfo = {
	toolName: string;
	state?: string;
	input?: unknown;
	output?: unknown;
};

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function str(value: unknown): string | null {
	return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function num(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function topicLabels(slugs: unknown): string[] {
	if (!Array.isArray(slugs)) return [];
	return slugs
		.map((slug) => (typeof slug === "string" ? (findIntakeTopic(slug)?.label ?? null) : null))
		.filter((label): label is string => label !== null);
}

/**
 * The plain-language account of a single call, built from what it was asked to
 * do (`input`) and what came back (`output`). Reading input as well as output
 * is deliberate: it's already there while the call is in flight, so a pending
 * Task can say which topic it's saving before the write lands.
 *
 * Return null when there's genuinely nothing to add beyond the summary line —
 * `ToolActivity` then skips the disclosure entirely rather than offering an
 * empty panel to open. Output shapes are documented in
 * packages/ai/src/chat/tools.ts.
 */
function toolDetail(info: ToolCallInfo): ToolDetail | null {
	const input = asRecord(info.input);
	const output = asRecord(info.output);
	const lines: string[] = [];

	switch (info.toolName) {
		case "intake_note_save": {
			const topic = str(input.topic);
			const label = topic ? findIntakeTopic(topic)?.label : null;
			if (label) lines.push(`Topic — ${label}`);
			const content = str(input.content);
			if (content) lines.push(`“${clamp(content)}”`);
			const remaining = topicLabels(output.remaining);
			if (output.readyToComplete === true) {
				lines.push("That's everything essential covered.");
			} else if (remaining.length > 0) {
				lines.push(`Still to cover: ${remaining.join(", ")}`);
			}
			break;
		}
		case "intake_complete": {
			const remaining = topicLabels(output.remaining);
			if (remaining.length > 0) lines.push(`Still to cover: ${remaining.join(", ")}`);
			else lines.push("Everything essential is covered.");
			break;
		}
		case "profile_save": {
			const saved = Array.isArray(output.saved) ? output.saved : Object.keys(input);
			for (const key of saved) {
				if (typeof key !== "string") continue;
				const value = input[key];
				if (value === undefined || value === null || value === "") continue;
				lines.push(`${PROFILE_FIELD_LABELS[key] ?? key} — ${String(value)}`);
			}
			break;
		}
		case "checkins_save": {
			const rating = num(input.rating) ?? num(output.rating);
			if (rating !== null) lines.push(`Rating — ${rating} out of 10`);
			const note = str(input.note) ?? str(output.note);
			if (note) lines.push(`“${clamp(note)}”`);
			const tags = Array.isArray(output.tags)
				? output.tags
				: Array.isArray(input.tags)
					? input.tags
					: [];
			const chips = tags.filter((tag): tag is string => typeof tag === "string");
			return { lines, chips: chips.length > 0 ? chips : undefined };
		}
		case "goals_manage": {
			// One tool, three actions — the detail line follows `input.action`,
			// since that's what the user actually asked for and it's present even
			// on a failed call where there's no output to read.
			if (input.action === "delete") {
				// The output carries only `{ id, deleted }` — there's no label left
				// to name once the row is gone, so this says what happened, no more.
				lines.push(
					output.deleted === false ? "That goal was already gone." : "The goal is no longer tracked."
				);
				break;
			}
			const label = str(output.label) ?? str(input.label);
			if (label) lines.push(`Goal — “${clamp(label, 80)}”`);
			const status = str(output.status) ?? str(input.status);
			if (status) {
				const rendered = GOAL_STATUS_LABELS[status] ?? status;
				lines.push(input.action === "set_status" ? `Now — ${rendered}` : `Status — ${rendered}`);
			}
			break;
		}
		case "sessions_history": {
			// Only the by-id form reaches here with something to say; the listing
			// form is intercepted by the sessions card.
			const title = str(output.title);
			if (title) lines.push(`Session — ${title}`);
			const summary = str(output.summary);
			if (summary) lines.push(clamp(summary));
			break;
		}
		case "sessions_analyze": {
			const windowDays = num(output.windowDays) ?? num(input.windowDays);
			if (windowDays !== null) lines.push(`Window — the last ${windowDays} days`);
			const sessions = num(output.totalSessions);
			const usages = num(output.totalTechniqueUsages);
			if (sessions !== null) {
				lines.push(
					usages !== null
						? `${sessions} sessions, ${usages} techniques used`
						: `${sessions} sessions`
				);
			}
			const school = str(output.mostUsedSchool);
			if (school) lines.push(`Leaning on — ${school}`);
			const trend = str(output.trend);
			if (trend) lines.push(`Trend — ${TREND_LABELS[trend] ?? trend}`);
			break;
		}
		case "recall_conversation_summaries": {
			// This tool returns a bare array, not an object.
			const summaries = Array.isArray(info.output) ? info.output : [];
			lines.push(
				summaries.length === 0
					? "No earlier conversations to draw on yet."
					: `Found ${summaries.length} past conversation${summaries.length === 1 ? "" : "s"}`
			);
			const titles = summaries
				.slice(0, 3)
				.map((summary) => str(asRecord(summary).title))
				.filter((title): title is string => title !== null);
			return { lines, chips: titles.length > 0 ? titles : undefined };
		}
		case "save_conversation_summary": {
			const title = str(output.title) ?? str(input.title);
			if (title) lines.push(`Title — ${title}`);
			const summary = str(input.summary) ?? str(output.summary);
			if (summary) lines.push(clamp(summary));
			break;
		}
		case "exercises_list": {
			const exercises = Array.isArray(output.exercises) ? output.exercises : [];
			lines.push(`Found ${exercises.length} exercise${exercises.length === 1 ? "" : "s"}`);
			const names = exercises
				.slice(0, 4)
				.map((exercise) => str(asRecord(exercise).name))
				.filter((name): name is string => name !== null);
			return { lines, chips: names.length > 0 ? names : undefined };
		}
		case "exercise_present": {
			const slug = str(output.exerciseSlug) ?? str(input.exerciseSlug);
			if (slug) lines.push(`Exercise — ${humanizeToolName(slug)}`);
			const instructions = str(output.instructions) ?? str(input.instructions);
			if (instructions) lines.push(clamp(instructions));
			break;
		}
		case "exercise_save": {
			const slug = str(output.exerciseSlug) ?? str(input.exerciseSlug);
			if (slug) lines.push(`Exercise — ${humanizeToolName(slug)}`);
			const summary = str(output.summary) ?? str(input.summary);
			if (summary) lines.push(clamp(summary));
			const drop = num(output.distressDrop) ?? num(input.distressDrop);
			if (drop !== null && drop !== 0) {
				lines.push(
					drop > 0 ? `Distress dropped ${drop} points` : `Distress rose ${Math.abs(drop)} points`
				);
			}
			break;
		}
		default:
			return null;
	}

	return lines.length > 0 ? { lines } : null;
}

/** True for an actual tool-call part (built-in `tool-<name>` or MCP-style
 * `dynamic-tool`). Mirrors message-row.tsx's own guard — the other UIMessage
 * part kinds ("text", "step-start", "reasoning", "source-url", "file",
 * "data-*") must never be sliced as if they carried a `tool-` prefix. */
function toolCallInfo(part: UIMessage["parts"][number]): ToolCallInfo {
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		type: string;
		toolName?: string;
		state?: string;
		input?: unknown;
		output?: unknown;
	};
	const toolName =
		part.type === "dynamic-tool" ? (toolPart.toolName ?? "tool") : part.type.slice("tool-".length);
	// `errorText` is deliberately dropped rather than carried through. On a
	// failed part it holds whatever the server's `toUIMessageStreamResponse`
	// `onError` returned — masked by design (see apps/web's
	// `src/features/chat/chat-errors.ts`), so there is nothing in it for a
	// user, and echoing it is the one way a provider or database error could
	// reach the screen. The tool's name plus FAILED_CALL_MESSAGE says
	// everything this surface should say.
	return {
		toolName,
		state: toolPart.state,
		input: toolPart.input,
		output: toolPart.output,
	};
}

function isPendingState(state: string | undefined): boolean {
	// A call can persist as "input-available" forever when the step loop ends
	// between the call and its result (see packages/ai/src/chat/execute.ts's
	// stopWhen) — that reads as pending, same as a live in-flight call.
	return state !== "output-available" && state !== "output-error";
}

/** The muted one-line form — used as the Task's trigger, and on its own when
 * there's nothing to expand. */
function ActivityLine({
	Icon,
	label,
	isPending,
	isError,
	children,
	className,
	...props
}: {
	Icon: LucideIcon;
	label: string;
	isPending: boolean;
	isError: boolean;
	children?: ReactNode;
} & ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"flex items-center gap-1.5 py-0.5 pl-1 text-left text-xs text-muted-foreground transition-colors",
				className
			)}
			{...props}
		>
			{isPending ? (
				<Icon className="size-3.5 shrink-0 animate-pulse text-muted-foreground/70" aria-hidden />
			) : isError ? (
				<AlertCircle className="size-3.5 shrink-0 text-destructive" aria-hidden />
			) : (
				<Check className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
			)}
			{isPending ? (
				<Shimmer as="span" className="italic" duration={1.2}>
					{`${label}…`}
				</Shimmer>
			) : (
				<span className={cn("italic", isError && "text-destructive")}>{label}</span>
			)}
			{children}
		</div>
	);
}

export function ToolActivity({ parts }: { parts: UIMessage["parts"][number][] }) {
	const infos = parts.map(toolCallInfo);
	if (infos.length === 0) return null;

	const isPending = infos.some((info) => isPendingState(info.state));
	const isError = !isPending && infos.some((info) => info.state === "output-error");

	const first = infos[0]!;
	// A failed call doesn't try to bend its own label into a failure sentence
	// ("Couldn't finish: saved a goal" — it didn't save anything). The summary
	// stays plain and the item below names which call it was and what came
	// back; a run with an error always has something to expand, so that detail
	// is never more than a click away.
	// While a call is still in flight it borrows the short, still-happening
	// phrasing — "Saving a profile note…", not "Saved to your profile…", which
	// claims a write that hasn't landed.
	const summary = isPending
		? infos.length > 1
			? `Doing ${infos.length} things`
			: toolShortLabel(first.toolName)
		: infos.length > 1
			? `Did ${infos.length} things`
			: isError
				? "Couldn't finish that"
				: toolStatusLabel(first.toolName);
	const SummaryIcon = infos.length > 1 ? ListChecks : toolStatusIcon(first.toolName);

	// Every call paired with what it has to say for itself. A failed call shows
	// its error instead of a detail — nothing was written, so there's nothing to
	// describe.
	const items = infos.map((info) => ({
		info,
		detail: info.state === "output-error" ? null : toolDetail(info),
	}));
	const hasSomethingToShow = items.some(
		(item) => item.detail !== null || item.info.state === "output-error"
	);

	// Nothing to expand — an unmapped or brand-new tool. Draw the plain line
	// rather than a disclosure that opens onto an empty panel.
	if (!hasSomethingToShow) {
		return (
			<ActivityLine
				data-tool={first.toolName}
				data-component="ToolActivity"
				className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
				Icon={SummaryIcon}
				label={summary}
				isPending={isPending}
				isError={isError}
			/>
		);
	}

	return (
		<Task
			data-tool={infos.length === 1 ? first.toolName : undefined}
			data-component="ToolActivity"
			className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
			defaultOpen={false}
		>
			<TaskTrigger
				className="group w-full cursor-pointer rounded-lg text-left hover:text-foreground"
				title={summary}
			>
				<ActivityLine Icon={SummaryIcon} label={summary} isPending={isPending} isError={isError}>
					<ChevronDown
						className="size-3.5 shrink-0 opacity-60 transition-transform group-data-[panel-open]:rotate-180"
						aria-hidden
					/>
				</ActivityLine>
			</TaskTrigger>
			{/* TaskContent supplies its own indent rail (`border-l-2 pl-4`) — the
			    className here only tightens its default spacing to this line's
			    muted, extra-small weight. */}
			<TaskContent className="text-xs [&>div]:mt-1.5 [&>div]:ml-2.5 [&>div]:pl-3">
				<>
					{items.map(({ info, detail }, i) => {
						const ItemIcon = toolStatusIcon(info.toolName);
						const failed = info.state === "output-error";
						// One call's summary line already names it — repeating the
						// short label under it ("Updated your profile details" /
						// "Profile details") is noise. A run of several needs the
						// header to tell its items apart, and a failure needs it to
						// say which call went wrong.
						const showHeader = infos.length > 1 || failed;
						const indent = showHeader ? "pl-4.5" : undefined;
						return (
							<TaskItem className="space-y-1 text-xs" key={i}>
								{showHeader && (
									<div className="flex items-center gap-1.5">
										<ItemIcon
											className={cn(
												"size-3 shrink-0",
												failed ? "text-destructive" : "text-muted-foreground/60",
												isPendingState(info.state) && "animate-pulse"
											)}
											aria-hidden
										/>
										<span className={cn("font-medium", failed && "text-destructive")}>
											{toolShortLabel(info.toolName)}
										</span>
									</div>
								)}
								{failed ? (
									<p className={cn("text-destructive/80", indent)}>{FAILED_CALL_MESSAGE}</p>
								) : (
									<div className={cn("space-y-1", indent)}>
										{detail?.lines.map((line, j) => (
											<p className="text-muted-foreground" key={j}>
												{line}
											</p>
										))}
										{detail?.chips && detail.chips.length > 0 && (
											<div className="flex flex-wrap gap-1 pt-0.5">
												{detail.chips.map((chip) => (
													<TaskItemFile key={chip}>{chip}</TaskItemFile>
												))}
											</div>
										)}
									</div>
								)}
							</TaskItem>
						);
					})}
				</>
			</TaskContent>
		</Task>
	);
}
