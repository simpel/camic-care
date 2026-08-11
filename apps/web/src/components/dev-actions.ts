"use server";

import { headers } from "next/headers";
import { auth, DEV_MAGIC_LINK_HEADER } from "@/lib/auth";
import { prisma } from "@repo/db";
import { resolveProfileId, inviteEmail, getMainThreadConversation } from "@repo/db/queries";
import { CREDIT_SUBUNITS } from "@repo/billing";

export type DevUserItem = {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  tierName?: string;
};

export async function getDevUsersAction(): Promise<DevUserItem[]> {
  if (process.env.NODE_ENV === "production") return [];

  const devUsers = await prisma.user.findMany({
    where: {
      id: {
        startsWith: "dev-seed-",
      },
    },
    include: {
      profile: {
        include: {
          subscription: {
            include: {
              tier: true,
            },
          },
        },
      },
    },
  });

  return devUsers.map((user) => ({
    id: user.id,
    name: user.name || "Unknown",
    email: user.email,
    isAdmin: user.role === "admin",
    tierName: user.profile.subscription?.tier.name,
  }));
}

export async function getCurrentCreditsAction(): Promise<{ current: number; max: number } | null> {
  if (process.env.NODE_ENV === "production") return null;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) return null;

  const profileId = await resolveProfileId(session.user.id);
  const billingAccount = await prisma.billingAccount.findUnique({
    where: { profileId },
    include: { profile: { include: { subscription: { include: { tier: true } } } } },
  });

  const totalMilliBalance = (billingAccount?.subscriptionMilliBalance ?? 0) + (billingAccount?.topupMilliBalance ?? 0);
  const credits = Math.floor(totalMilliBalance / CREDIT_SUBUNITS);
  const maxCredits = billingAccount?.profile.subscription?.tier.credits ?? 0;

  return { current: credits, max: maxCredits };
}

export async function switchDevUserAction(userId: string): Promise<{ success: boolean; error?: string; token?: string }> {
  if (process.env.NODE_ENV === "production") {
    return { success: false, error: "Not available in production" };
  }

  const devUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  if (!devUser?.email) {
    return { success: false, error: "Unknown dev user" };
  }

  const reqHeaders = new Headers(await headers());
  reqHeaders.set(DEV_MAGIC_LINK_HEADER, "1");

  try {
    await auth.api.signInMagicLink({
      body: { email: devUser.email },
      headers: reqHeaders,
    });
  } catch (err) {
    console.error("[switchDevUserAction] signInMagicLink threw:", err);
  }

  const token = globalThis.__devMagicLinkToken;
  globalThis.__devMagicLinkToken = undefined;
  
  if (!token) {
    return { success: false, error: "Failed to mint dev session" };
  }

  return { success: true, token };
}

export async function getWaitlistCodeAction(): Promise<{ code: string; email: string } | null> {
  if (process.env.NODE_ENV === "production") return null;

  const DEV_WAITLIST_EMAIL = "dev-waitlist@local.test";
  const entry = await prisma.waitlistEntry.upsert({
    where: { email: DEV_WAITLIST_EMAIL },
    create: { email: DEV_WAITLIST_EMAIL },
    update: {},
    include: { inviteCode: true },
  });

  if (entry.inviteCode && !entry.inviteCode.revokedAt && !entry.inviteCode.consumedAt) {
    return { email: entry.email, code: entry.inviteCode.code };
  }

  const { code, email } = await inviteEmail(DEV_WAITLIST_EMAIL);
  return { email, code };
}

function formatPart(part: unknown): string | null {
  if (!part || typeof part !== "object") return null;
  const p = part as Record<string, unknown>;

  // Text part
  if (p.type === "text" && typeof p.text === "string") {
    const trimmed = p.text.trim();
    return trimmed ? trimmed : null;
  }

  // Tool part
  const isTool =
    (typeof p.type === "string" && p.type.startsWith("tool-")) ||
    p.type === "tool-call" ||
    p.type === "tool-invocation" ||
    !!p.toolName;

  if (isTool) {
    const rawName =
      (p.toolName as string) ||
      (typeof p.type === "string" && p.type.startsWith("tool-")
        ? p.type.slice(5)
        : (p.type as string));

    let inputStr = "";
    if (p.input !== undefined) {
      inputStr = typeof p.input === "string" ? p.input : JSON.stringify(p.input, null, 2);
    } else if (p.args !== undefined) {
      inputStr = typeof p.args === "string" ? p.args : JSON.stringify(p.args, null, 2);
    }

    let outputStr = "";
    if (p.state === "output-error" || p.errorText) {
      outputStr = `Error: ${String(p.errorText || p.error || "Tool call failed")}`;
    } else if (p.output !== undefined) {
      outputStr = typeof p.output === "string" ? p.output : JSON.stringify(p.output, null, 2);
    } else if (p.result !== undefined) {
      outputStr = typeof p.result === "string" ? p.result : JSON.stringify(p.result, null, 2);
    }

    let formattedTool = `[Tool Call: ${rawName}]`;
    if (inputStr) {
      formattedTool += `\nInput: ${inputStr}`;
    }
    if (outputStr) {
      formattedTool += `\nOutput: ${outputStr}`;
    }
    return formattedTool;
  }

  return null;
}

function formatMessageParts(parts: unknown): string {
  if (typeof parts === "string") return parts;
  if (!Array.isArray(parts)) return "";
  const formattedParts: string[] = [];
  for (const part of parts) {
    const formatted = formatPart(part);
    if (formatted) {
      formattedParts.push(formatted);
    }
  }
  return formattedParts.join("\n\n");
}

export async function getMainThreadTranscriptAction(): Promise<{
  transcript: string;
  success: boolean;
  error?: string;
}> {
  if (process.env.NODE_ENV === "production") {
    return { transcript: "", success: false, error: "Not available in production" };
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return { transcript: "", success: false, error: "Unauthorized" };
  }

  const result = await getMainThreadConversation(session.user.id);
  if (!result || result.messages.length === 0) {
    return { transcript: "", success: true };
  }

  const lines: string[] = [];
  for (const m of result.messages) {
    const content = formatMessageParts(m.parts);
    if (!content) continue;
    const roleLabel = m.role === "user" ? "User" : m.role === "assistant" ? "Assistant" : m.role;
    lines.push(`${roleLabel}:\n${content}`);
  }

  const transcript = lines.join("\n\n---\n\n");
  return { transcript, success: true };
}
