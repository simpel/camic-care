"use client";

import NumberFlow from "@number-flow/react";
import { StatTile } from "@repo/ui/components/stat-tile";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { CheckCircle2, Clock } from "lucide-react";
import Link from "next/link";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
	toolNameFromPart,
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

/** Renders `reports_list` — progress reports that already exist. PageIntro header layout
 * places the action button to the right of the Hero Heading. No divider lines between list items.
 */
export function ReportsListCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<ReportsListOutput>(part);
	const tool = toolNameFromPart(part);
	const component = "ReportsListCard";
	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your reports…" tool={tool} component={component} />;

	const reports = output?.reports ?? [];

	const content = reports.length === 0 ? (
		<ChatCard.Empty tool={tool} component={component}>
			No reports yet — the first one arrives on schedule.
		</ChatCard.Empty>
	) : (
		<ChatCard.Body tool={tool} component={component}>
			{/* PageIntro Header Layout: StatTile + Right-aligned Action */}
			<div className="flex items-center justify-between gap-4 pb-2">
				<StatTile label="Progress reports" value={reports.length} />

				{mode === "panel" && (
					<Button variant="outline" size="sm" render={<Link href="/profile/settings" />} nativeButton={false}>
						Report settings
					</Button>
				)}
			</div>

			{/* List Items using spacing instead of divider lines */}
			<div className="flex flex-col gap-2.5 pt-1">
				{reports.map((report) => (
					<div
						key={report.id}
						className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5"
					>
						<div className="flex flex-col gap-0.5">
							<span className="font-medium text-foreground text-xs sm:text-sm">
								{report.subject ?? `${report.cadence} report`}
							</span>
							<span className="text-[11px] text-muted-foreground">
								{shortDate(report.periodStart)} – {shortDate(report.periodEnd)}
							</span>
						</div>

						<div className="shrink-0">
							{report.sentAt ? (
								<Badge
									variant="outline"
									className="gap-1 text-[11px] font-normal py-0.5 px-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
								>
									<CheckCircle2 className="size-3 shrink-0" />
									Sent {shortDate(report.sentAt)}
								</Badge>
							) : (
								<Badge
									variant="outline"
									className="gap-1 text-[11px] font-normal py-0.5 px-2 bg-muted text-muted-foreground border-border/50"
								>
									<Clock className="size-3 shrink-0" />
									Scheduled
								</Badge>
							)}
						</div>
					</div>
				))}
			</div>
		</ChatCard.Body>
	);

	if (mode === "content") return content;
	return <ChatCard tool={tool} component={component}>{content}</ChatCard>;
}
