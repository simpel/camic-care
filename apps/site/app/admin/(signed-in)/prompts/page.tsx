import type { Metadata } from "next";
import { adminApi } from "../../../../lib/api.ts";

export const metadata: Metadata = { title: "Prompts" };

export default async function PromptsPage() {
  const answer = await (await adminApi()).prompts.$get();
  if (!answer.ok) throw new Error(`The prompts answered ${answer.status}`);
  const { prompts } = await answer.json();

  return (
    <>
      <h1>Prompts</h1>
      <p>What the AI is told. The look for danger and the check of each question keep the others safe, so those two are changed only in the code.</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Prompt</th>
              <th>In use now</th>
              <th>Model</th>
              <th>Changed</th>
            </tr>
          </thead>
          <tbody>
            {prompts.map((prompt) => (
              <tr key={prompt.name}>
                <td>
                  <a href={`/admin/prompts/${prompt.name}`}>{prompt.label}</a>
                </td>
                <td>
                  {prompt.version}, {prompt.note ?? "from the code"}
                </td>
                <td>{prompt.model}</td>
                <td>{prompt.editable ? "Here" : "Only in the code"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
