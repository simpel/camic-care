"use client";

import { StatTile } from "@repo/ui/components/stat-tile";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { CheckCircle2, Clock } from "lucide-react";
import Link from "next/link";
import { ChatCard } from "./chat-card";
import { shortDate } from "./format";

export type ReportRow = {
	id: string;
	cadence: string;
	periodStart: string;
	periodEnd: string;
	subject: string | null;
	sentAt: string | null;
};

/** The progress reports already sent, newest first. */
export function ReportsListCard({ reports }: { reports: ReportRow[] }) {
	const content = reports.length === 0 ? (
		<ChatCard.Empty>
			No reports yet — the first one arrives on schedule.
		</ChatCard.Empty>
	) : (
		<ChatCard.Body>
			{/* PageIntro Header Layout: StatTile + Right-aligned Action */}
			<div className="flex items-center justify-between gap-4 pb-2">
				<StatTile label="Progress reports" value={reports.length} />

									<Button variant="outline" size="sm" render={<Link href="/account/settings" />} nativeButton={false}>
						Report settings
					</Button>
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

	return <ChatCard component="ReportsListCard">{content}</ChatCard>;
}
