import { Prisma, prisma } from "../index";

export type DailyCount = { date: string; count: number };

export type DailySourceCount = { date: string; mcp: number; app: number };

export type TopTechnique = {
  id: string;
  name: string;
  slug: string;
  area: string;
  mcpCount: number;
  appCount: number;
};

export type TopExercise = {
  id: string;
  name: string;
  slug: string;
  category: string;
  submissionCount: number;
  avgDistressDrop: number | null;
};

export type AdminUsageMetrics = {
  topTechniques: TopTechnique[];
  topExercises: TopExercise[];
  totalExerciseSubmissions: number;
  sessionsPerDay: DailyCount[];
  checkinsPerDay: DailySourceCount[];
  userMessagesPerDay: DailyCount[];
  activeUsers: number;
  messagesPerUserPerDay: number;
};

/** Day-bucketed count of `createdAt` timestamps on `table` within the window,
 * zero-filled for days with no rows so charts don't show gaps as missing
 * data points.
 *
 * Exported for `admin-retrieval-metrics.ts`, which charts the same shape over
 * the suggestion-gate and offer tables. The zero-filling is the reason to share
 * it rather than re-derive it: a chart that silently omits quiet days reads as
 * missing instrumentation rather than as a quiet day. */
export async function countPerDay(
  table: Prisma.Sql,
  where: Prisma.Sql,
  from: Date,
  to: Date,
): Promise<DailyCount[]> {
  const rows = await prisma.$queryRaw<{ date: Date; count: bigint }[]>(Prisma.sql`
    SELECT date_trunc('day', "createdAt") AS date, COUNT(*) AS count
    FROM ${table}
    WHERE ${where}
    GROUP BY 1
    ORDER BY 1
  `);

  const byDay = new Map(rows.map((row) => [row.date.toISOString().slice(0, 10), Number(row.count)]));

  const days: DailyCount[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    days.push({ date: key, count: byDay.get(key) ?? 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/** Day-bucketed count of `createdAt` timestamps on `table` within the window,
 * split by the row's `source` ("mcp" vs "app") and zero-filled on both sides
 * for days with no rows of that source. */
async function countPerDaySplitBySource(
  table: Prisma.Sql,
  where: Prisma.Sql,
  from: Date,
  to: Date,
): Promise<DailySourceCount[]> {
  const rows = await prisma.$queryRaw<{ date: Date; source: string; count: bigint }[]>(Prisma.sql`
    SELECT date_trunc('day', "createdAt") AS date, source, COUNT(*) AS count
    FROM ${table}
    WHERE ${where}
    GROUP BY 1, 2
    ORDER BY 1
  `);

  const byDay = new Map<string, { mcp: number; app: number }>();
  for (const row of rows) {
    const key = row.date.toISOString().slice(0, 10);
    const bucket = byDay.get(key) ?? { mcp: 0, app: 0 };
    if (row.source === "mcp") bucket.mcp = Number(row.count);
    else bucket.app = Number(row.count);
    byDay.set(key, bucket);
  }

  const days: DailySourceCount[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    const bucket = byDay.get(key) ?? { mcp: 0, app: 0 };
    days.push({ date: key, mcp: bucket.mcp, app: bucket.app });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/** Product-engagement detail for the Usage admin page: top techniques by
 * uses in the window, daily time series for sessions/check-ins/messages, and
 * a per-active-user daily message rate. Distinct from
 * `getAdminUsageActivity`'s flat window totals (used on the Dashboard
 * overview card) — this powers charts and the technique leaderboard. */
export async function getAdminUsageMetrics(from: Date, to: Date): Promise<AdminUsageMetrics> {
  const windowClause = Prisma.sql`"createdAt" >= ${from} AND "createdAt" < ${to}`;

  const [topTechniquesRaw, topExercisesRaw, sessionsPerDay, checkinsPerDay, userMessagesPerDay, activeProfiles] =
    await Promise.all([
      prisma.$queryRaw<
        { id: string; name: string; slug: string; area: string; mcpCount: bigint; appCount: bigint }[]
      >(Prisma.sql`
        SELECT
          t.id, t.name, t.slug, a.name AS area,
          COUNT(u.id) FILTER (WHERE u.source = 'mcp') AS "mcpCount",
          COUNT(u.id) FILTER (WHERE u.source = 'app') AS "appCount"
        FROM technique_usage u
        JOIN technique t ON t.id = u."techniqueId"
        JOIN area a ON a.id = t."areaId"
        WHERE u."createdAt" >= ${from} AND u."createdAt" < ${to}
        GROUP BY t.id, t.name, t.slug, a.name
        ORDER BY COUNT(u.id) DESC
        LIMIT 8
      `),
      prisma.$queryRaw<
        { id: string; name: string; slug: string; category: string; submissionCount: bigint; avgDistressDrop: number | null }[]
      >(Prisma.sql`
        SELECT
          e.id, e.name, e.slug, e.category,
          COUNT(es.id) AS "submissionCount",
          AVG(es."distressDrop") AS "avgDistressDrop"
        FROM exercise_submission es
        JOIN exercise e ON e.id = es."exerciseId"
        WHERE es."createdAt" >= ${from} AND es."createdAt" < ${to}
        GROUP BY e.id, e.name, e.slug, e.category
        ORDER BY COUNT(es.id) DESC
        LIMIT 8
      `),
      countPerDay(Prisma.sql`chat_thread`, Prisma.sql`kind = 'session' AND ${windowClause}`, from, to),
      countPerDaySplitBySource(Prisma.sql`mood_checkin`, windowClause, from, to),
      countPerDay(Prisma.sql`chat_message`, Prisma.sql`role = 'user' AND ${windowClause}`, from, to),
      prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(DISTINCT "profileId") AS count
        FROM (
          SELECT "profileId", "createdAt" FROM technique_usage
          UNION ALL
          SELECT "profileId", "createdAt" FROM mood_checkin
          UNION ALL
          SELECT ct."profileId", cm."createdAt" FROM chat_message cm
          JOIN chat_thread ct ON ct.id = cm."threadId"
          WHERE cm.role = 'user'
        ) activity
        WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
      `),
    ]);

  const activeUsers = Number(activeProfiles[0]?.count ?? 0);
  const totalUserMessages = userMessagesPerDay.reduce((sum, day) => sum + day.count, 0);
  const numDays = Math.max(userMessagesPerDay.length, 1);
  const messagesPerUserPerDay = activeUsers > 0 ? totalUserMessages / activeUsers / numDays : 0;

  const topExercises = topExercisesRaw.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    submissionCount: Number(row.submissionCount),
    avgDistressDrop: row.avgDistressDrop !== null ? Number(row.avgDistressDrop) : null,
  }));

  const totalExerciseSubmissions = topExercises.reduce((sum, e) => sum + e.submissionCount, 0);

  return {
    topTechniques: topTechniquesRaw.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      area: row.area,
      mcpCount: Number(row.mcpCount),
      appCount: Number(row.appCount),
    })),
    topExercises,
    totalExerciseSubmissions,
    sessionsPerDay,
    checkinsPerDay,
    userMessagesPerDay,
    activeUsers,
    messagesPerUserPerDay,
  };
}
