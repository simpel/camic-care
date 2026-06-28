interface D1Result {
  results: Record<string, unknown>[];
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<{ meta: { last_row_id: number } }>;
  all<T = Record<string, unknown>>(): Promise<D1Result & { results: T[] }>;
}

interface D1Database {
  prepare(query: string): D1Statement;
  exec(query: string): Promise<unknown>;
}

function getDb(env: Record<string, unknown>): D1Database | undefined {
  return env["DB"] as D1Database | undefined;
}

export async function recordInvocation(
  env: Record<string, unknown>,
  sessionId: string,
  toolId: string,
  school: string
): Promise<void> {
  const db = getDb(env);
  if (!db) return;

  try {
    // Upsert session (creates with 30-day TTL if new; ignores if already exists)
    await db
      .prepare(
        `INSERT OR IGNORE INTO sessions (id, created_at, expires_at)
         VALUES (?, datetime('now'), datetime('now', '+30 days'))`
      )
      .bind(sessionId)
      .run();

    // Record invocation metadata only — no content
    await db
      .prepare(
        `INSERT INTO tool_invocations (session_id, tool_id, school, invoked_at)
         SELECT ?, ?, ?, datetime('now')
         WHERE EXISTS (
           SELECT 1 FROM sessions WHERE id = ? AND expires_at > datetime('now')
         )`
      )
      .bind(sessionId, toolId, school, sessionId)
      .run();
  } catch {
    // D1 errors never fail the tool response
  }
}

export interface InvocationRecord {
  tool_id: string;
  school: string;
  invoked_at: string;
}

export async function getSessionHistory(
  env: Record<string, unknown>,
  sessionId: string
): Promise<InvocationRecord[]> {
  const db = getDb(env);
  if (!db) return [];

  try {
    const { results } = await db
      .prepare(
        `SELECT ti.tool_id, ti.school, ti.invoked_at
         FROM tool_invocations ti
         JOIN sessions s ON s.id = ti.session_id
         WHERE ti.session_id = ? AND s.expires_at > datetime('now')
         ORDER BY ti.invoked_at ASC`
      )
      .bind(sessionId)
      .all<InvocationRecord>();
    return results;
  } catch {
    return [];
  }
}

export async function recordCheckIn(
  env: Record<string, unknown>,
  sessionId: string
): Promise<number | null> {
  const db = getDb(env);
  if (!db) return null;

  try {
    const result = await db
      .prepare(
        `INSERT INTO check_ins (session_id, checked_in_at)
         SELECT ?, datetime('now')
         WHERE EXISTS (
           SELECT 1 FROM sessions WHERE id = ? AND expires_at > datetime('now')
         )`
      )
      .bind(sessionId, sessionId)
      .run();
    return result.meta.last_row_id ?? null;
  } catch {
    return null;
  }
}
