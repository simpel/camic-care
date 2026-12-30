"use server";

import { redirect } from "next/navigation";
import { API, authPost, forgetSignIn, saveSignIn, signedInAs } from "../../../lib/api.ts";

export type SignIn = { email: string; codeSent: boolean; error?: string };

const TOO_MANY = "That was too many tries. Wait a minute.";

export async function signIn(before: SignIn, form: FormData): Promise<SignIn> {
  const code = String(form.get("code") ?? "").trim();
  if (!before.codeSent || form.has("restart")) {
    const email = String(form.get("email") ?? before.email).trim().toLowerCase();
    const sent = await authPost("/email-otp/send-verification-otp", { email, type: "sign-in" });
    if (sent.ok) return { email, codeSent: true };
    return { email, codeSent: false, error: sent.status === 429 ? TOO_MANY : "We couldn't send a code. Check the address." };
  }

  const answer = await authPost("/sign-in/email-otp", { email: before.email, otp: code });
  const token = answer.headers.get("set-auth-token");
  if (!answer.ok || !token) return { ...before, error: answer.status === 429 ? TOO_MANY : "That code doesn't work. Check it, or get a new one." };
  return enter(token);
}

/** Without a code, on your own computer. Only `pnpm dev` has the other end: apps/api/src/dev.ts. */
export async function signInLocally(): Promise<SignIn> {
  const before = { email: "", codeSent: false };
  if (process.env.NODE_ENV !== "development") return before;
  const answer = await fetch(`${API()}/dev/sign-in`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@example.com" }) });
  const token = answer.headers.get("set-auth-token");
  return token ? enter(token) : { ...before, error: "admin@example.com isn't in ADMIN_EMAILS." };
}

async function enter(token: string): Promise<SignIn> {
  // Anyone can have an account, so the API has to say that this one is an admin's before it's kept.
  const allowed = await fetch(`${API()}/admin/waitlist`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!allowed.ok) {
    await authPost("/sign-out", {}, token);
    return { email: "", codeSent: false, error: "This account isn't an admin." };
  }
  await saveSignIn(token);
  redirect("/admin");
}

export async function signOut() {
  const token = await signedInAs();
  if (token) await authPost("/sign-out", {}, token);
  await forgetSignIn();
  redirect("/admin/sign-in");
}
