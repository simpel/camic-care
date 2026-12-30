import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminApi } from "../../../../../lib/api.ts";
import { Watch } from "../watch.tsx";
import { STATES, score, time } from "../words.ts";

export const metadata: Metadata = { title: "Eval run" };

const word = (passed: boolean | null) => (passed === null ? "No answer" : passed ? "Passed" : "Failed");

export default async function EvalRunPage({ params }: { params: Promise<{ id: string }> }) {
  const answer = await (await adminApi()).evals[":id"].$get({ param: await params });
  if (answer.status === 404) notFound();
  if (!answer.ok) throw new Error(`The eval run answered ${answer.status}`);
  const run = await answer.json();

  return (
    <>
      <p>
        <a href="/admin/evals">All evals</a>
      </p>
      <h1>{run.title}</h1>
      <p role="status">
        {score(run)}
        {STATES[run.state]}.
      </p>
      <p className="note">
        {time(run.startedAt)}, <a href={`/admin/prompts/${run.name}`}>prompt {run.version}</a>
        {run.isDraft && " (tried from the prompt's page)"}, {run.model}
      </p>
      {run.state === "running" && <Watch />}
      <div className="scroll">
        <table className="cases">
          <thead>
            <tr>
              <th>Result</th>
              <th>Given</th>
              <th>Expected</th>
              <th>Got</th>
            </tr>
          </thead>
          <tbody>
            {run.results.map((result) => (
              <tr key={result.caseId}>
                <td>
                  <strong className={result.passed === false ? "failed" : undefined}>{word(result.passed)}</strong>
                  {result.before !== null && result.before !== result.passed && <span className="note">{word(result.before)} last time</span>}
                  <span className="note">{result.caseId}</span>
                </td>
                <td>{result.given}</td>
                <td>{result.expects}</td>
                <td>{result.got}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
