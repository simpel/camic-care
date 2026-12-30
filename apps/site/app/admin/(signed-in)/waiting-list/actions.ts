"use server";

import { revalidatePath } from "next/cache";
import { adminApi } from "../../../../lib/api.ts";

export type Result = { done?: string; error?: string };

const people = (count: number) => (count === 1 ? "1 person" : `${count} people`);
const FAILED = "That didn't work. Nothing was changed.";

export async function add(text: string): Promise<Result> {
  const emails = text.split(/[\s,;]+/).filter(Boolean);
  if (!emails.length) return { error: "Write at least one address." };
  const answer = await (await adminApi()).waitlist.$post({ json: { emails } });
  if (!answer.ok) return { error: FAILED };
  const { added, already, invalid } = await answer.json();
  revalidatePath("/admin/waiting-list");
  const done = [`Added ${people(added)}.`, already && `${people(already)} already on the list.`].filter(Boolean).join(" ");
  return { done, ...(invalid.length && { error: `Not addresses: ${invalid.join(", ")}` }) };
}

export async function invite(ids: string[], again: boolean): Promise<Result> {
  const answer = await (await adminApi()).waitlist.invite.$post({ json: { ids, again } });
  if (!answer.ok) return { error: "The invitations weren't sent. Nobody was marked as invited." };
  const { invited } = await answer.json();
  revalidatePath("/admin/waiting-list");
  return { done: `Invited ${people(invited)}.` };
}

export async function remove(id: string): Promise<Result> {
  const answer = await (await adminApi()).waitlist[":id"].$delete({ param: { id } });
  if (!answer.ok) return { error: FAILED };
  revalidatePath("/admin/waiting-list");
  return { done: "Removed." };
}
