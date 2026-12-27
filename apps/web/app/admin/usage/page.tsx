import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@repo/db";
import { getAdminUsageMetrics } from "@repo/db/queries";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Section } from "@repo/ui/components/section";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { StatTile } from "@repo/ui/components/stat-tile";
import { DailyBarChart } from "@repo/ui/components/daily-bar-chart";
import { StackedDailyBarChart } from "@repo/ui/components/stacked-daily-bar-chart";
import { StackedTechniqueBarChart } from "@repo/ui/components/stacked-technique-bar-chart";
import { getMcpToolStats } from "@/lib/mcp-analytics";
import {
  computeTrend,
  getStatsPeriodRange,
  parseStatsPeriod,
  STATS_PERIOD_COOKIE,
  STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
  title: "Admin: Usage",
};

function formatDuration(ms: number): string {
  if (ms <= 0) return "—";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

export default async function AdminUsagePage() {
  const cookieStore = await cookies();
  const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
  const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period);

  const [
    usageCount,
    prevUsageCount,
    checkinCount,
    prevCheckinCount,
    usageMetrics,
    prevUsageMetrics,
    mcpToolStats,
    prevMcpToolStats,
  ] = await Promise.all([
    prisma.techniqueUsage.count({ where: { createdAt: { gte: from, lt: to } } }),
    prisma.techniqueUsage.count({ where: { createdAt: { gte: prevFrom, lt: prevTo } } }),
    prisma.moodCheckin.count({ where: { createdAt: { gte: from, lt: to } } }),
    prisma.moodCheckin.count({ where: { createdAt: { gte: prevFrom, lt: prevTo } } }),
    getAdminUsageMetrics(from, to),
    getAdminUsageMetrics(prevFrom, prevTo),
    getMcpToolStats({ from, to }),
    getMcpToolStats({ from: prevFrom, to: prevTo }),
  ]);

  const engagementStats = [
    {
      label: "Sessions started",
      value: usageCount,
      trend: computeTrend(usageCount, prevUsageCount),
    },
    {
      label: "Check-ins logged",
      value: checkinCount,
      trend: computeTrend(checkinCount, prevCheckinCount),
    },
    {
      label: "Active users",
      value: usageMetrics.activeUsers,
      trend: computeTrend(usageMetrics.activeUsers, prevUsageMetrics.activeUsers),
    },
    {
      label: "Messages / user / day",
      value: usageMetrics.messagesPerUserPerDay,
      format: { maximumFractionDigits: 1 },
      trend: computeTrend(usageMetrics.messagesPerUserPerDay, prevUsageMetrics.messagesPerUserPerDay),
    },
  ];

  const toolActivityStats = [
    {
      label: "Tool calls",
      value: mcpToolStats.totalCalls,
      trend: computeTrend(mcpToolStats.totalCalls, prevMcpToolStats.totalCalls),
    },
    {
      label: "Sessions",
      value: mcpToolStats.sessionCount,
      trend: computeTrend(mcpToolStats.sessionCount, prevMcpToolStats.sessionCount),
    },
    {
      label: "Avg session length",
      value: formatDuration(mcpToolStats.avgSessionDurationMs),
      trend: computeTrend(mcpToolStats.avgSessionDurationMs, prevMcpToolStats.avgSessionDurationMs),
    },
    {
      label: "Error rate",
      value: formatPercent(mcpToolStats.errorRate),
      // Lower is better for error rate — invert the up/down read so a drop shows as a "good" down-trend.
      trend: computeTrend(prevMcpToolStats.errorRate, mcpToolStats.errorRate),
    },
  ];

  return (
    <div className="flex flex-col">
      <BreadcrumbPortal>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Home
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/admin" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Admin
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">Usage</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Usage</PageIntro.Title>
        </PageIntro.Main>
      </PageIntro>

      <div className="flex w-full flex-col gap-6">
        <Section>
          <Section.Heading>Engagement</Section.Heading>
          <Section.Intro>
            Trends compare against the prior {STATS_PERIOD_LABELS[period]} period.
          </Section.Intro>
          <Section.Content>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              {engagementStats.map((stat) => (
                <StatTile
                  key={stat.label}
                  label={stat.label}
                  value={stat.value}
                  format={stat.format}
                  trend={stat.trend}
                />
              ))}
            </div>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Sessions started per day</Section.Heading>
          <Section.Content>
            <DailyBarChart data={usageMetrics.sessionsPerDay} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Check-ins per day</Section.Heading>
          <Section.Content>
            <StackedDailyBarChart data={usageMetrics.checkinsPerDay} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>User messages per day</Section.Heading>
          <Section.Content>
            <DailyBarChart data={usageMetrics.userMessagesPerDay} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Most used techniques</Section.Heading>
          <Section.Content>
            {usageMetrics.topTechniques.length === 0 ? (
              <p className="text-sm text-muted-foreground">No technique usage in this period.</p>
            ) : (
              <StackedTechniqueBarChart data={usageMetrics.topTechniques} />
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Most used interactive exercises</Section.Heading>
          <Section.Content>
            {usageMetrics.topExercises.length === 0 ? (
              <p className="text-sm text-muted-foreground">No exercise submissions recorded in this period.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {usageMetrics.topExercises.map((exercise) => (
                  <div
                    key={exercise.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-4"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-base font-medium">{exercise.name}</span>
                      <span className="text-xs text-muted-foreground">
                        Category: {exercise.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-6 text-sm tabular-nums">
                      <div className="flex flex-col items-end">
                        <span className="font-semibold">{exercise.submissionCount} completions</span>
                        <span className="text-xs text-muted-foreground">
                          {exercise.avgDistressDrop !== null
                            ? `Avg relief: -${exercise.avgDistressDrop.toFixed(1)} pts`
                            : "No SUDs recorded"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Tool activity</Section.Heading>
          <Section.Intro>
            Last {STATS_PERIOD_LABELS[period]}. Sessions are derived from
            tool-call gaps ({process.env.MCP_SESSION_IDLE_MINUTES ?? "30"} min
            idle timeout) — a proxy for engaged time, not an exact
            measurement.
          </Section.Intro>
          <Section.Content>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              {toolActivityStats.map((stat) => (
                <StatTile
                  key={stat.label}
                  label={stat.label}
                  value={stat.value}
                  trend={stat.trend}
                />
              ))}
            </div>

            <div className="flex flex-col gap-5">
              {mcpToolStats.callsByTool.map((tool) => (
                <div
                  key={tool.toolName}
                  className="flex items-baseline justify-between gap-4"
                >
                  <span className="text-base font-medium">{tool.toolName}</span>
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                    {tool.count} calls
                  </span>
                </div>
              ))}
            </div>
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
