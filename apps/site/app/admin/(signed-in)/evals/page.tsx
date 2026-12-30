import type { Metadata } from "next";
import { adminApi } from "../../../../lib/api.ts";
import { STATES, score, time } from "./words.ts";
import { Start } from "./start.tsx";

export const metadata: Metadata = { title: "Evals" };

export default async function EvalsPage() {
  const answer = await (await adminApi()).evals.$get();
  if (!answer.ok) throw new Error(`The evals answered ${answer.status}`);
  const { sets } = await answer.json();

  return (
    <>
      <h1>Evals</h1>
      <p>Made-up cases that try the prompts against the real AI. A run takes a minute or two.</p>
      {sets.map((set) => (
        <section key={set.name}>
          <h2>{set.title}</h2>
          <p>
            {set.about}. {set.cases} cases.
          </p>
          <Start set={set.name} title={set.title} />
          {set.runs.length > 0 && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Run</th>
                    <th>Result</th>
                    <th>Prompt</th>
                    <th>Model</th>
                  </tr>
                </thead>
                <tbody>
                  {set.runs.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <a href={`/admin/evals/${run.id}`}>{time(run.startedAt)}</a>
                      </td>
                      <td>
                        {score(run)}
                        {STATES[run.state]}
                      </td>
                      <td>
                        {run.version}
                        {run.version === set.version && " (now)"}
                      </td>
                      <td>{run.model}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
