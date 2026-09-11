"use server";

import { z } from "zod";
import { prisma } from "@repo/db";
import { getCachedSession } from "@/lib/auth";
import { getCachedProfileId } from "@/lib/profile";
import { rateLimit } from "@/lib/rate-limit";

/**
 * What the feedback dialog is allowed to send.
 *
 * A Server Action is a public HTTP endpoint with a stable id — and since
 * CVE-2026-64643 that id is discoverable whether or not the dialog was ever
 * opened — so the client-side form is a convenience and this is the check.
 * Everything here is bounded: `content` maps to an unbounded `@db.Text`
 * column, and the four client-supplied environment strings were being written
 * verbatim at whatever length the caller chose.
 *
 * `category` mirrors `feedback-dialog.tsx`'s own `CATEGORIES`, including the
 * empty string the combobox produces when the selected category is toggled
 * off; `normalizeCategory` folds that to `null` so the column holds one
 * representation of "none" rather than two.
 */
const FEEDBACK_CATEGORIES = ["general", "bug", "feature", "question"] as const;

const feedbackSchema = z.object({
  content: z.string().trim().min(1, "Write something first.").max(10_000),
  // Recorded to know which screen the feedback is about. Length-capped rather
  // than URL-validated: it comes from `window.location.href`, and a value that
  // somehow isn't a URL is still more useful stored than rejected.
  clientUrl: z.string().max(2_048),
  clientUserAgent: z.string().max(512),
  clientScreenSize: z.string().max(32),
  clientDevice: z.string().max(128),
  category: z.enum(FEEDBACK_CATEGORIES).or(z.literal("")).nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
  shareData: z.boolean(),
});

function normalizeCategory(category: string | null): string | null {
  return category ? category : null;
}

/** Ten submissions per account per ten minutes. Well clear of anyone actually
 * reporting bugs, and it turns an unbounded write loop into a bounded one.
 * Keyed on the profile rather than the IP: the endpoint requires a session, so
 * the account is the real identity, and an office behind one NAT shouldn't
 * share a budget. */
const FEEDBACK_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };

export type SubmitFeedbackResult = { ok: true } | { ok: false; error: string };

/**
 * Records one feedback submission, plus the "include my data" choice so the
 * dialog can default to it next time.
 *
 * Returns a result rather than throwing: the dialog toasts off the outcome,
 * and a validation complaint or a rate-limit refusal is a routine, user-caused
 * shape that shouldn't surface as a 500.
 */
export async function submitFeedback(
  content: string,
  clientUrl: string,
  clientUserAgent: string,
  clientScreenSize: string,
  clientDevice: string,
  category: string | null,
  rating: number | null,
  shareData: boolean
): Promise<SubmitFeedbackResult> {
  const session = await getCachedSession();
  if (!session) {
    return { ok: false, error: "You've been signed out. Sign in and try again." };
  }

  const parsed = feedbackSchema.safeParse({
    content,
    clientUrl,
    clientUserAgent,
    clientScreenSize,
    clientDevice,
    category,
    rating,
    shareData,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't send that." };
  }

  const profileId = await getCachedProfileId(session.user.id);

  const limit = rateLimit(`feedback:${profileId}`, FEEDBACK_LIMIT);
  if (!limit.ok) {
    return { ok: false, error: "That's a lot of feedback — try again in a few minutes." };
  }

  const values = parsed.data;

  // Save their preference for next time
  await prisma.feedbackPreference.upsert({
    where: { profileId },
    create: { profileId, shareData: values.shareData },
    update: { shareData: values.shareData },
  });

  await prisma.feedback.create({
    data: {
      profileId,
      content: values.content,
      url: values.clientUrl,
      userAgent: values.clientUserAgent,
      device: values.clientDevice,
      screenSize: values.clientScreenSize,
      category: normalizeCategory(values.category),
      rating: values.rating,
    },
  });

  return { ok: true };
}
