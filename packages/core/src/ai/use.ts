import { type AiOutcome, prisma } from "@camic/db";
import { PROMPTS } from "./live.ts";

/** US dollars for a million tokens, from OpenAI's price list on 30 December 2026. Add a model here when one is taken into use. */
const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6.1-terra": { input: 1, cached: 0.05, output: 5 },
  "gpt-6.2-sol": { input: 2, cached: 0.1, output: 10 },
  // Its input is mostly pictures. The few words cost less, $5, so the sum is a little high.
  "gpt-image-2.6-flare": { input: 8, cached: 2, output: 30 },
};

type Row = { isEval: boolean; day: string; prompt: string; model: string; outcome: AiOutcome; calls: number; input: number; cached: number; output: number };
type Total = { calls: number; notUsed: number; failed: number; dollars: number };

const costOf = ({ model, input, cached, output }: Row) => {
  const price = PRICES[model];
  return price ? ((input - cached) * price.input + cached * price.cached + output * price.output) / 1_000_000 : 0;
};

const sum = (rows: Row[]): Total => {
  const total: Total = { calls: 0, notUsed: 0, failed: 0, dollars: 0 };
  for (const row of rows) {
    total.calls += row.calls;
    if (row.outcome === "brokeRules" || row.outcome === "stopped") total.notUsed += row.calls;
    if (row.outcome === "tooSlow" || row.outcome === "failed") total.failed += row.calls;
    total.dollars += costOf(row);
  }
  return total;
};

const groupBy = (rows: Row[], key: "day" | "prompt" | "model") => {
  const groups = Map.groupBy(rows, (row) => row[key]);
  return [...groups].map(([name, group]) => ({ name, ...sum(group) }));
};

/** How AI has been used in the last days, in Swedish time. Only numbers, since that is all we keep. */
export async function aiUse(days: number) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const [all, times] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT to_char("at" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Stockholm', 'YYYY-MM-DD') AS day, prompt, model, outcome::text AS outcome, "evalRunId" IS NOT NULL AS "isEval",
        count(*)::int AS calls, coalesce(sum("inputTokens"), 0)::float AS input, coalesce(sum("cachedTokens"), 0)::float AS cached, coalesce(sum("outputTokens"), 0)::float AS output
      FROM ai_call WHERE "at" >= ${since} GROUP BY 1, 2, 3, 4, 5 ORDER BY 1 DESC`,
    prisma.$queryRaw<{ prompt: string; usual: number; slow: number }[]>`
      SELECT prompt, percentile_cont(0.5) WITHIN GROUP (ORDER BY ms)::float AS usual, percentile_cont(0.95) WITHIN GROUP (ORDER BY ms)::float AS slow
      FROM ai_call WHERE "at" >= ${since} AND "evalRunId" IS NULL GROUP BY 1`,
  ]);
  const { evals = [], parents = [] } = Object.groupBy(all, (row) => (row.isEval ? "evals" : "parents"));
  const labels: Record<string, string> = PROMPTS;
  return {
    total: sum(parents),
    /** Our own tries with made-up cases, which are in none of the other numbers. */
    evals: sum(evals),
    days: groupBy(parents, "day"),
    prompts: groupBy(parents, "prompt")
      .sort((a, b) => b.dollars - a.dollars)
      .map((prompt) => {
        const time = times.find((t) => t.prompt === prompt.name);
        return { ...prompt, label: labels[prompt.name] ?? prompt.name, usualMs: Math.round(time?.usual ?? 0), slowMs: Math.round(time?.slow ?? 0) };
      }),
    /** Their cost is missing from the sums. */
    withoutPrice: [...new Set(all.map((row) => row.model))].filter((model) => !PRICES[model]),
  };
}

/** The AI's look for danger in the last hour. When it can't run the chats go on with fixed texts, so nobody would notice. */
export async function dangerCheckHealth() {
  const recent = { prompt: "danger", evalRunId: null, at: { gte: new Date(Date.now() - 60 * 60 * 1000) } };
  const [calls, failed] = await Promise.all([prisma.aiCall.count({ where: recent }), prisma.aiCall.count({ where: { ...recent, outcome: { in: ["tooSlow", "failed"] } } })]);
  return { calls, failed, isBad: failed >= 3 && failed * 5 >= calls };
}
