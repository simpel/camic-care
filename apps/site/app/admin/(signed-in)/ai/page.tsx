import type { Metadata } from "next";
import { adminApi } from "../../../../lib/api.ts";

export const metadata: Metadata = { title: "AI use" };

const PERIODS = { "1": "Last 24 hours", "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" };

const dollars = (amount: number) => `$${amount.toFixed(amount < 1 ? 4 : 2)}`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const share = (part: number, whole: number) => (part ? `${part} (${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%)` : "0");

export default async function AiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = String((await searchParams).days);
  const days = Object.hasOwn(PERIODS, asked) ? asked : "30";
  const answer = await (await adminApi()).ai.$get({ query: { days } });
  if (!answer.ok) throw new Error(`The use of AI answered ${answer.status}`);
  const use = await answer.json();

  return (
    <>
      <h1>AI use</h1>
      <p>
        {use.total.calls} calls for {dollars(use.total.dollars)}. {share(use.total.notUsed, use.total.calls)} not used, {share(use.total.failed, use.total.calls)} failed.
        {use.evals.calls > 0 && ` Evals made another ${use.evals.calls} calls for ${dollars(use.evals.dollars)}, which aren't in the tables.`}
      </p>
      {use.withoutPrice.length > 0 && <p className="notice">We have no price for {use.withoutPrice.join(", ")}, so the cost is higher than shown.</p>}
      <form className="find">
        <select name="days" defaultValue={days} aria-label="Period">
          {Object.entries(PERIODS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button>Show</button>
      </form>

      <h2>By prompt</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Prompt</th>
              <th className="number">Calls</th>
              <th className="number">Not used</th>
              <th className="number">Failed</th>
              <th className="number">Usual time</th>
              <th className="number">Slowest 5%</th>
              <th className="number">Cost</th>
            </tr>
          </thead>
          <tbody>
            {use.prompts.map((prompt) => (
              <tr key={prompt.name}>
                <td>{prompt.label}</td>
                <td className="number">{prompt.calls}</td>
                <td className="number">{share(prompt.notUsed, prompt.calls)}</td>
                <td className="number">{share(prompt.failed, prompt.calls)}</td>
                <td className="number">{seconds(prompt.usualMs)}</td>
                <td className="number">over {seconds(prompt.slowMs)}</td>
                <td className="number">{dollars(prompt.dollars)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!use.prompts.length && <p>No calls yet.</p>}
      </div>
      <p className="note">Not used: the answer broke a rule or was stopped by the check, and the parent got the fixed text. Failed: no answer, or too slow.</p>

      <h2>By day</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th className="number">Calls</th>
              <th className="number">Not used</th>
              <th className="number">Failed</th>
              <th className="number">Cost</th>
            </tr>
          </thead>
          <tbody>
            {use.days.map((day) => (
              <tr key={day.name}>
                <td>{day.name}</td>
                <td className="number">{day.calls}</td>
                <td className="number">{share(day.notUsed, day.calls)}</td>
                <td className="number">{share(day.failed, day.calls)}</td>
                <td className="number">{dollars(day.dollars)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
