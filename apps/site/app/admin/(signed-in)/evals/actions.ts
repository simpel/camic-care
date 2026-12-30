"use server";

import { redirect } from "next/navigation";
import { adminApi } from "../../../../lib/api.ts";

const WHY = { running: "Another set is running. Wait until it's done.", no_key: "The API has no OPENAI_API_KEY, so there is no AI to try.", invalid_input: "There is no such set." };

export async function start(_before: string, form: FormData): Promise<string> {
  // The API checks the name.
  const set = String(form.get("set")) as "danger";
  const answer = await (await adminApi()).evals.$post({ json: { set } });
  if (!answer.ok) {
    const { error } = (await answer.json()) as { error?: keyof typeof WHY };
    return (error && WHY[error]) ?? "That didn't work.";
  }
  const { id } = (await answer.json()) as { id: string };
  redirect(`/admin/evals/${id}`);
}
