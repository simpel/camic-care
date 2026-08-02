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
 * cron's (metered) job and an on-demand path is a separate feature (#116). */
export function ReportsListCard({ part }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<ReportsListOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your reports…" />;

	const reports = output?.reports ?? [];

	return (
		<ChatCard>
			<ChatCard.Header
				title="Your progress reports"
				meta={reports.length > 0 ? `${reports.length}` : undefined}
			/>
			{reports.length === 0 ? (
				<ChatCard.Empty>No reports yet — the first one arrives on schedule.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					{reports.map((report) => (
						<div key={report.id} className="flex flex-col gap-0.5">
							<span>{report.subject ?? `${report.cadence} report`}</span>
							<span className="text-xs text-muted-foreground">
								{shortDate(report.periodStart)} – {shortDate(report.periodEnd)}
								{report.sentAt ? ` · sent ${shortDate(report.sentAt)}` : ""}
							</span>
						</div>
					))}
				</ChatCard.Body>
			)}
			<ChatCard.Footer href="/you/settings">Report settings</ChatCard.Footer>
		</ChatCard>
	);
}
