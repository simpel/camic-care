import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../header-nav";
import { getMcpToolStats, STATS_WINDOW_DAYS } from "@/lib/mcp-analytics";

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
  const [
    userCount,
    techniqueCount,
    schoolCount,
    categoryCount,
    usageCount,
    mostUsed,
    mcpToolStats,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.technique.count(),
    prisma.school.count(),
    prisma.category.count(),
    prisma.techniqueUsage.count(),
    prisma.technique.findMany({
      orderBy: { usageCount: "desc" },
      take: 5,
      include: { category: true },
    }),
    getMcpToolStats(),
  ]);

  const stats = [
    { label: "Users", value: userCount },
    { label: "Techniques", value: techniqueCount },
    { label: "Schools", value: schoolCount },
    { label: "Categories", value: categoryCount },
    { label: "Sessions logged", value: usageCount },
  ];

  const toolActivityStats = [
    { label: "Tool calls", value: mcpToolStats.totalCalls },
    { label: "Active users", value: mcpToolStats.activeUsers },
    { label: "Sessions", value: mcpToolStats.sessionCount },
    { label: "Avg session length", value: formatDuration(mcpToolStats.avgSessionDurationMs) },
    { label: "Error rate", value: formatPercent(mcpToolStats.errorRate) },
  ];

  return (
    <div className="flex flex-col">
      <PageHeader>
        <PageHeader.Breadcrumb>
          <PageHeader.Brand>
            <Link href="/admin">
              <WordMark>Atarasia</WordMark>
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

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-16">
        <section className="flex flex-col gap-6">
          <h2 className="text-2xl font-semibold">Overview</h2>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1">
                <span className="text-3xl font-semibold tabular-nums">{stat.value}</span>
                <span className="text-sm text-muted-foreground">{stat.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="text-2xl font-semibold">Most used techniques</h2>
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
            <h2 className="text-2xl font-semibold">Tool activity</h2>
            <p className="text-sm text-muted-foreground">
              Last {STATS_WINDOW_DAYS} days. Sessions are derived from tool-call
              gaps ({process.env.MCP_SESSION_IDLE_MINUTES ?? "30"} min idle
              timeout) — a proxy for engaged time, not an exact measurement.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {toolActivityStats.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1">
                <span className="text-3xl font-semibold tabular-nums">{stat.value}</span>
                <span className="text-sm text-muted-foreground">{stat.label}</span>
              </div>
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
