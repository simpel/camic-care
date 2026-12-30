"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminApi } from "../../../../lib/api.ts";

const WHY: Record<string, string> = {
  running: "Another eval is running. Wait until it's done.",
  no_key: "The API has no OPENAI_API_KEY, so there is no AI to try.",
  not_passed: "Every case in its evals has to pass first.",
  locked: "This prompt can only be changed in the code.",
  invalid_input: "Write between 50 and 10,000 characters, and say what you changed.",
};
const why = async (answer: { json: () => Promise<unknown> }) => WHY[((await answer.json()) as { error?: string }).error ?? ""] ?? "That didn't work. Nothing was changed.";

// The API checks what is sent. These only give it the types it wants.
const nameIn = (form: FormData) => String(form.get("name")) as "reply";

export async function save(_before: string, form: FormData): Promise<string> {
  const name = nameIn(form);
  const answer = await (await adminApi()).prompts[":name"].$post({
    param: { name },
    json: { rules: String(form.get("rules")), model: String(form.get("model")) as "gpt-6-luna", note: String(form.get("note")) },
  });
  if (!answer.ok) return why(answer);
  const { id } = await answer.json();
  redirect(`/admin/prompts/${name}?version=${id}`);
}

export async function tryDraft(_before: string, form: FormData): Promise<string> {
  const answer = await (await adminApi()).evals.$post({ json: { set: nameIn(form), versionId: String(form.get("versionId")) } });
  if (!answer.ok) return why(answer);
  const { id } = (await answer.json()) as { id: string };
  redirect(`/admin/evals/${id}`);
}

export async function publish(_before: string, form: FormData): Promise<string> {
  const name = nameIn(form);
  const answer = await (await adminApi()).prompts[":name"].live.$post({ param: { name }, json: { versionId: String(form.get("versionId")) || null } });
  if (!answer.ok) return why(answer);
  revalidatePath("/admin/prompts", "layout");
  return "";
}
