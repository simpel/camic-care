"use server";

import { z } from "zod";
import { joinWaitlist as joinWaitlistEntry } from "@repo/db/queries";

const emailSchema = z.string().trim().toLowerCase().email();

export type JoinWaitlistResult = { status: "ok" } | { status: "error"; message: string };

export async function joinWaitlist(rawEmail: string): Promise<JoinWaitlistResult> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  await joinWaitlistEntry(parsed.data);
  return { status: "ok" };
}
