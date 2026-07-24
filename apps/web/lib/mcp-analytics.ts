import { prisma } from "@repo/db";

export const STATS_WINDOW_DAYS = 90;

export type ToolCallCount = { toolName: string; count: number };

export type McpSession = { start: Date; end: Date; count: number };

export type McpToolStats = {
  totalCalls: number;
  callsByTool: ToolCallCount[];
  activeUsers: number;
  errorRate: number;
  sessionCount: number;
  avgSessionDurationMs: number;
};

function idleThresholdMs(): number {
  const minutes = Number(process.env.MCP_SESSION_IDLE_MINUTES ?? 30);
  return minutes * 60 * 1000;
}

/**
 * The MCP server is stateless (no protocol-level session), so "sessions"
 * are derived from tool-call timestamps: a new session starts whenever the
 * gap since the previous call exceeds idleMs. This is a proxy for real
 * engaged time, not an exact measurement.
 */
export function deriveSessions(timestamps: Date[], idleMs: number): McpSession[] {
  if (timestamps.length === 0) return [];
  const sorted = [...timestamps].sort((a, b) => a.getTime() - b.getTime());

  const sessions: McpSession[] = [];
  let start = sorted[0]!;
  let end = sorted[0]!;
  let count = 0;

  for (const current of sorted) {
    if (current.getTime() - end.getTime() > idleMs) {
      sessions.push({ start, end, count });
      start = current;
      count = 0;
    }
    end = current;
    count += 1;
  }
  sessions.push({ start, end, count });

  return sessions;
}

export async function getMcpToolStats(): Promise<McpToolStats> {
  const since = new Date(Date.now() - STATS_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const events = await prisma.mcpToolEvent.findMany({
    where: { createdAt: { gte: since } },
    select: { profileId: true, toolName: true, success: true, createdAt: true },
  });

  const idleMs = idleThresholdMs();

  const callsByToolMap = new Map<string, number>();
  const timestampsByProfile = new Map<string, Date[]>();
  let successCount = 0;

  for (const event of events) {
    callsByToolMap.set(event.toolName, (callsByToolMap.get(event.toolName) ?? 0) + 1);
    if (event.success) successCount += 1;
    const profileTimestamps = timestampsByProfile.get(event.profileId) ?? [];
    profileTimestamps.push(event.createdAt);
    timestampsByProfile.set(event.profileId, profileTimestamps);
  }

  const allSessions = [...timestampsByProfile.values()].flatMap((timestamps) =>
    deriveSessions(timestamps, idleMs),
  );
  const totalDurationMs = allSessions.reduce(
    (sum, session) => sum + (session.end.getTime() - session.start.getTime()),
    0,
  );

  return {
    totalCalls: events.length,
    callsByTool: [...callsByToolMap.entries()]
      .map(([toolName, count]) => ({ toolName, count }))
      .sort((a, b) => b.count - a.count),
    activeUsers: timestampsByProfile.size,
    errorRate: events.length === 0 ? 0 : 1 - successCount / events.length,
    sessionCount: allSessions.length,
    avgSessionDurationMs:
      allSessions.length === 0 ? 0 : totalDurationMs / allSessions.length,
  };
}
