import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminApi } from "../../../../../lib/api.ts";
import { STATES, score, time } from "../../evals/words.ts";
import { publish, tryDraft } from "../actions.ts";
import { Act } from "../act.tsx";
import { Edit } from "../edit.tsx";

export const metadata: Metadata = { title: "Prompt" };

type Props = { params: Promise<{ name: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PromptPage({ params, searchParams }: Props) {
  const { name } = await params;
  // The API checks the name.
  const answer = await (await adminApi()).prompts[":name"].$get({ param: { name: name as "reply" } });
  if ((answer.status as number) === 400) notFound();
  if (!answer.ok) throw new Error(`The prompt answered ${answer.status}`);
  const prompt = await answer.json();
  const asked = (await searchParams).version;
  const opened = prompt.versions.find((version) => version.id === asked);
  const start = opened ?? { ...prompt.live, rules: asked === "code" ? prompt.code.rules : prompt.live.rules };

  return (
    <>
      <p>
        <a href="/admin/prompts">All prompts</a>
      </p>
      <h1>{prompt.label}</h1>
      <p>
        In use now: {prompt.live.version} on {prompt.live.model}, {prompt.live.id ? "written here" : "from the code"}.
      </p>
      {prompt.codeMovedOn && (
        <p className="notice">
          The text in the code has changed since the one in use was written, and that change isn&apos;t in use. <a href="?version=code">Start from the text in the code</a>
        </p>
      )}
      {prompt.editable ? (
        <>
          <Edit key={`${start.id} ${asked === "code"}`} name={name} rules={start.rules} model={start.model} models={prompt.models} from={opened ? `${opened.version}, ${opened.note}` : asked === "code" ? "the text in the code" : "what is in use"} />
          <h2>Versions</h2>
          <p className="note">A new version can be used once every case in its evals has passed. One that has been in use can be used again right away.</p>
          <div className="scroll">
            <table className="versions">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>What changed</th>
                  <th>Model</th>
                  <th>Evals</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {prompt.versions.map((version) => (
                  <tr key={version.id}>
                    <td>
                      <a href={`?version=${version.id}`}>{version.version}</a>
                    </td>
                    <td>
                      {version.note}
                      <br />
                      <span className="note">{time(version.createdAt)}</span>
                    </td>
                    <td>{version.model}</td>
                    <td>
                      {version.run ? (
                        <a href={`/admin/evals/${version.run.id}`}>
                          {score(version.run)}
                          {STATES[version.run.state]}
                        </a>
                      ) : (
                        "Not tried"
                      )}
                    </td>
                    <td className="actions">
                      {version.id === prompt.live.id && <strong>In use</strong>}
                      <Act action={tryDraft} name={name} versionId={version.id} about={version.version}>
                        Try
                      </Act>
                      {version.canGoLive && (
                        <Act action={publish} name={name} versionId={version.id} about={version.version}>
                          {version.publishedAt ? "Use again" : "Use"}
                        </Act>
                      )}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <a href="?version=code">{prompt.code.version}</a>
                  </td>
                  <td>The text in the code</td>
                  <td />
                  <td />
                  <td className="actions">
                    {prompt.live.id ? (
                      <Act action={publish} name={name} versionId="" about="the text in the code">
                        Use again
                      </Act>
                    ) : (
                      <strong>In use</strong>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <p className="notice">This one keeps the others safe, so it can only be changed in the code.</p>
          <div className="text">{prompt.live.rules}</div>
        </>
      )}
    </>
  );
}
