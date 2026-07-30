import { APP_NAME } from "@/lib/app-name";
import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@repo/db";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Heading } from "@repo/ui/components/heading";
import { PageHeader } from "@repo/ui/components/page-header";
import { StatTile } from "@repo/ui/components/stat-tile";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../src/components/header-nav";
import { StatsPeriodSelector } from "../../../src/components/stats-period-selector";
import { getMcpToolStats } from "@/lib/mcp-analytics";
import {
  computeTrend,
  getStatsPeriodRange,
  parseStatsPeriod,
  STATS_PERIOD_COOKIE,
  STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
  title: "Admin: Statistics",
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

export default async function AdminStatisticsPage() {
  const cookieStore = await cookies();
  const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
  const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period);

  const [
    userCount,
    prevUserCount,
    techniqueCount,
    prevTechniqueCount,
    schoolCount,
    prevSchoolCount,
    categoryCount,
    prevCategoryCount,
    usageCount,
    prevUsageCount,
    mostUsed,
    mcpToolStats,
    prevMcpToolStats,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { lt: from } } }),
    prisma.technique.count(),
    prisma.technique.count({ where: { createdAt: { lt: from } } }),
    prisma.school.count(),
    prisma.school.count({ where: { createdAt: { lt: from } } }),
    prisma.category.count(),
    prisma.category.count({ where: { createdAt: { lt: from } } }),
    prisma.techniqueUsage.count(),
    prisma.techniqueUsage.count({ where: { createdAt: { lt: from } } }),
    prisma.technique.findMany({
      orderBy: { usageCount: "desc" },
      take: 5,
      include: { category: true },
    }),
    getMcpToolStats({ from, to }),
    getMcpToolStats({ from: prevFrom, to: prevTo }),
  ]);

  const stats = [
    { label: "Users", value: userCount, trend: computeTrend(userCount, prevUserCount) },
    {
      label: "Techniques",
      value: techniqueCount,
      trend: computeTrend(techniqueCount, prevTechniqueCount),
    },
    { label: "Schools", value: schoolCount, trend: computeTrend(schoolCount, prevSchoolCount) },
    {
      label: "Categories",
      value: categoryCount,
      trend: computeTrend(categoryCount, prevCategoryCount),
    },
    {
      label: "Sessions logged",
      value: usageCount,
      trend: computeTrend(usageCount, prevUsageCount),
    },
  ];

  const toolActivityStats = [
    {
      label: "Tool calls",
      value: mcpToolStats.totalCalls,
      trend: computeTrend(mcpToolStats.totalCalls, prevMcpToolStats.totalCalls),
    },
    {
      label: "Active users",
      value: mcpToolStats.activeUsers,
      trend: computeTrend(mcpToolStats.activeUsers, prevMcpToolStats.activeUsers),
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
      <PageHeader>
        <PageHeader.Breadcrumb>
          <PageHeader.Brand>
            <Link href="/admin">
              <WordMark>{APP_NAME}</WordMark>
            </Link>
          </PageHeader.Brand>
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
                <BreadcrumbPage className="text-accent-foreground">Statistics</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <PageHeader.BreadcrumbActions>
            <HeaderNav loggedIn />
          </PageHeader.BreadcrumbActions>
        </PageHeader.Breadcrumb>

        <PageHeader.Body>
          <PageHeader.Main>
            <PageHeader.Eyebrow>Admin</PageHeader.Eyebrow>
            <PageHeader.Title>Statistics</PageHeader.Title>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Trends compare against the prior {STATS_PERIOD_LABELS[period]} period.
          </p>
          <StatsPeriodSelector value={period} />
        </div>

        <section className="flex flex-col gap-6">
          <Heading>Overview</Heading>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {stats.map((stat) => (
              <StatTile key={stat.label} label={stat.label} value={stat.value} trend={stat.trend} />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <Heading>Most used techniques</Heading>
          <div className="flex flex-col gap-5">
            {mostUsed.map((technique) => (
              <Link
                key={technique.id}
                href={`/techniques/${technique.slug}`}
                className="group flex items-baseline justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-heading text-xs font-normal text-muted-foreground">
                    {technique.category.name}
                  </span>
                  <span className="text-base font-medium group-hover:underline">
                    {technique.name}
                  </span>
                </div>
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                  {technique.usageCount} uses
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Heading>Tool activity</Heading>
            <p className="text-sm text-muted-foreground">
              Last {STATS_PERIOD_LABELS[period]}. Sessions are derived from tool-call
              gaps ({process.env.MCP_SESSION_IDLE_MINUTES ?? "30"} min idle
              timeout) — a proxy for engaged time, not an exact measurement.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {toolActivityStats.map((stat) => (
              <StatTile key={stat.label} label={stat.label} value={stat.value} trend={stat.trend} />
            ))}
          </div>

          <div className="flex flex-col gap-5">
            {mcpToolStats.callsByTool.map((tool) => (
              <div key={tool.toolName} className="flex items-baseline justify-between gap-4">
                <span className="text-base font-medium">{tool.toolName}</span>
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                  {tool.count} calls
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
