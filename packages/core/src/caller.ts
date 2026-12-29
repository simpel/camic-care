import { prisma } from "@camic/db";
import { isMarket } from "./markets.ts";
import type { Caller, Channel } from "./tool.ts";

/** Who may connect a client that isn't ours. Read on every call, so taking someone off the list works at once. */
function mayConnectThirdParty(email: string): boolean {
  const allowed = (process.env.THIRD_PARTY_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  return allowed.includes(email.toLowerCase());
}

/**
 * The caller behind a verified sign-in. The role and country come from the account, never from the client.
 * Null when the account is gone, or may not use this channel.
 */
export async function callerFor(userId: string, channel: Channel): Promise<Caller | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { profile: true } });
  if (!user) return null;
  if (channel === "third_party" && !mayConnectThirdParty(user.email)) return null;

  // Everyone starts as a parent: teens can't sign up yet.
  const profile = user.profile ?? (await prisma.profile.upsert({ where: { id: userId }, create: { id: userId, role: "parent" }, update: {} }));
  return { profileId: profile.id, role: profile.role, market: isMarket(profile.market) ? profile.market : null, channel, aiAgreed: profile.aiAgreedAt !== null };
}
