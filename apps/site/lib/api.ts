import type { Admin } from "@camic/api/admin";
import { hc } from "hono/client";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

/** The API, over the private network in production. The site has no database and no secrets of its own. */
export const API = () => process.env.API_INTERNAL_URL || process.env.API_URL || "";

/** The visitor's address, which the API needs to count tries. Our proxy sets it and drops any a visitor sends. */
export const forwarded = (from: Headers): Record<string, string> => {
  const address = from.get("x-forwarded-for");
  return address ? { "x-forwarded-for": address } : {};
};

const COOKIE = "camic_admin";
const WEEK = 7 * 24 * 60 * 60;
const cookie = { name: COOKIE, path: "/admin", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" } as const;

export const signedInAs = async () => (await cookies()).get(COOKIE)?.value;
export const saveSignIn = async (token: string) => void (await cookies()).set({ ...cookie, value: token, maxAge: WEEK });
export const forgetSignIn = async () => void (await cookies()).set({ ...cookie, value: "", maxAge: 0 });

/** Sign-in on the API, by the same emailed code as the app. */
export const authPost = async (path: string, body: object, token?: string) =>
  fetch(`${API()}/auth${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Better Auth wants to see a website it trusts. This server is the one asking.
      origin: process.env.API_URL ?? "",
      ...forwarded(await headers()),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

/** The admin's part of the API. It checks who is asking on every call; whoever may not is sent to sign in. */
export async function adminApi() {
  const token = await signedInAs();
  if (!token) redirect("/admin/sign-in");
  return hc<Admin>(`${API()}/admin`, {
    headers: { authorization: `Bearer ${token}` },
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await fetch(input, { ...init, cache: "no-store" });
      if (response.status === 401 || response.status === 403) redirect("/admin/sign-in");
      return response;
    },
  });
}
