"use client";

import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
	type ChatCardProps,
} from "./chat-card";

type ReportRow = {
	id: string;
	cadence: string;
	periodStart: string;
	periodEnd: string;
	subject: string | null;
	sentAt: string | null;
};

type ReportsListOutput = { reports?: ReportRow[] };

/** Renders `reports_list` — progress reports that already exist. Read-only
 * by design: nothing on this card generates one, since generation is the
 * cron's (metered) job and an on-demand path is a separate feature (#116).
 * `mode` picks the shell (#122): see `ChatCardProps`. */
export function ReportsListCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<ReportsListOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your reports…" />;

	const reports = output?.reports ?? [];

	const content = (
		<>
			<ChatCard.Header
				title="Your progress reports"
				meta={reports.length > 0 ? `${reports.length}` : undefined}
			/>
			{reports.length === 0 ? (
				<ChatCard.Empty>No reports yet — the first one arrives on schedule.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					{reports.map((report) => (
						<div
							key={report.id}
							className="group flex flex-col gap-0.5 rounded-lg border border-transparent bg-transparent p-2 transition-colors duration-300 hover:border-border/50 hover:bg-background/50"
						>
							<span className="font-medium">{report.subject ?? `${report.cadence} report`}</span>
							<span className="text-xs text-muted-foreground">
								{shortDate(report.periodStart)} – {shortDate(report.periodEnd)}
								{report.sentAt ? ` · sent ${shortDate(report.sentAt)}` : ""}
							</span>
						</div>
					))}
				</ChatCard.Body>
			)}
		</>
	);

	if (mode === "content") return content;
	return (
		<ChatCard>
			{content}
			<ChatCard.Footer href="/profile/settings">Report settings</ChatCard.Footer>
		</ChatCard>
	);
}
