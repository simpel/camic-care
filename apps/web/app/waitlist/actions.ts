"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { joinWaitlist as joinWaitlistEntry, redeemInviteCode } from "@repo/db/queries";
import { safeRedirectPath } from "@/lib/redirect";
import {
  createSiteAccessToken,
  SITE_ACCESS_COOKIE,
  SITE_ACCESS_COOKIE_OPTIONS,
} from "@/lib/site-access";

const codeSchema = z.string().trim().min(1);
const emailSchema = z.string().trim().toLowerCase().email();

const REDEEM_ERROR_MESSAGES: Record<Exclude<Awaited<ReturnType<typeof redeemInviteCode>>, "ok">, string> = {
  invalid: "That code isn't valid.",
  revoked: "That code has been revoked.",
  expired: "That code has expired.",
  exhausted: "That code has already been used.",
};

export type RedeemCodeResult = { status: "ok"; redirectTo: string } | { status: "error"; message: string };

export async function redeemCode(
  rawCode: string,
  redirectTarget: string | null,
): Promise<RedeemCodeResult> {
  const parsed = codeSchema.safeParse(rawCode);
  if (!parsed.success) {
    return { status: "error", message: "Enter an invite code." };
  }

  const result = await redeemInviteCode(parsed.data);
  if (result !== "ok") {
    return { status: "error", message: REDEEM_ERROR_MESSAGES[result] };
  }

  const cookieStore = await cookies();
  cookieStore.set(SITE_ACCESS_COOKIE, createSiteAccessToken(), SITE_ACCESS_COOKIE_OPTIONS);

  return { status: "ok", redirectTo: safeRedirectPath(redirectTarget) ?? "/" };
}

export type JoinWaitlistResult = { status: "ok" } | { status: "error"; message: string };

export async function joinWaitlist(rawEmail: string): Promise<JoinWaitlistResult> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }

  await joinWaitlistEntry(parsed.data);
  return { status: "ok" };
}
