import { z } from "zod";

export const FollowUpOut = z.object({
  happened: z.string(),
  lead: z.enum(["helped", "noticed", "hardest"]).describe("What the note is about"),
  note: z.string(),
});

export const latestFollowUp = { orderBy: { createdAt: "desc" }, take: 1 } as const;
