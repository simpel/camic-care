import { prisma } from "@camic/db";
import { expect, it } from "vitest";
import { app } from "./app.ts";
import { dev } from "./dev.ts";

const signIn = (as: string) => dev.request("/sign-in", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: as }) });

it("signs in as a local admin, with a session the API takes", async () => {
  const response = await signIn("admin@example.com");
  const authorization = `Bearer ${response.headers.get("set-auth-token")}`;
  expect((await app.request("/admin/waitlist", { headers: { authorization } })).status).toBe(200);
});

it("signs in as nobody else", async () => {
  expect((await signIn("someone@example.com")).status).toBe(404);
  expect(await prisma.user.count({ where: { email: "someone@example.com" } })).toBe(0);
});

it("isn't part of the API that production starts", async () => {
  expect((await app.request("/dev/people")).status).toBe(404);
  expect((await app.request("/dev/sign-in", { method: "POST" })).status).toBe(404);
});
