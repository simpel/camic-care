import { PEOPLE } from "@camic/core/dev";
import { prisma } from "@camic/db";
import { Hono } from "hono";
import { z } from "zod";
import { admins } from "./admin.ts";
import { auth } from "./auth.ts";

/**
 * Signs in without a code, as one of the made-up people or as a local admin. Only `pnpm dev` starts it, through
 * dev-server.ts. Production starts server.ts, which never loads this file.
 */
if (process.env.NODE_ENV === "production") throw new Error("Signing in without a code is never for production.");

const people = Object.values(PEOPLE);

export const dev = new Hono()
  .get("/people", async (c) => {
    const made = await prisma.user.findMany({ where: { id: { in: people.map((p) => p.id) } }, select: { id: true } });
    return c.json({ people: people.filter((p) => made.some(({ id }) => id === p.id)).map(({ email, name, about, isNew }) => ({ email, name, about, isNew })) });
  })
  .post("/sign-in", async (c) => {
    const body = z.object({ email: z.string() }).safeParse(await c.req.json().catch(() => null));
    const email = body.data?.email;
    if (!email || !(people.some((p) => p.email === email) || admins().includes(email))) return c.json({ error: "not_found" }, 404);
    const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
    const { headers } = await auth.api.signInEmailOTP({ body: { email, otp }, returnHeaders: true });
    c.header("set-auth-token", headers.get("set-auth-token") ?? undefined);
    return c.json({ signedIn: true });
  });
