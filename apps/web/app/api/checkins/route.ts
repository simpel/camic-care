import { NextResponse } from "next/server";
import { z } from "zod";
import { saveMoodCheckin } from "@repo/db/queries";
import { MAX_MOOD_RATING, MIN_MOOD_RATING } from "@repo/db/constants";
import { readJson, requireApiUser } from "@/lib/api-route";

const CheckinSchema = z.object({
  rating: z.number().int().min(MIN_MOOD_RATING).max(MAX_MOOD_RATING),
});

/** Saves a tap on the mood scale in the main chat. */
export async function POST(req: Request) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;
  const parsed = await readJson(req, CheckinSchema);
  if (!parsed.ok) return parsed.response;
  const { id } = await saveMoodCheckin(user.userId, parsed.body);
  return NextResponse.json({ id });
}
