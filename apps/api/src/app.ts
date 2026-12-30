import { type Caller, ToolError, callTool, callerFor, pictureFile, resultSchema, toolsFor } from "@camic/core";
import { prisma } from "@camic/db";
import { clientIp, createApp, required } from "@camic/server";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { admin } from "./admin.ts";
import { AUTH_PATH, appToken, auth } from "./auth.ts";
import { sendWaitlistWelcome } from "./email.ts";
import { consentPage, signInPage } from "./pages.ts";

const SITE_URL = required("SITE_URL");

export const app = createApp();

app.on(["GET", "POST"], [`${AUTH_PATH}/*`, "/.well-known/*"], (c) => auth.handler(c.req.raw));
app.get("/sign-in", (c) => signInPage(c));
app.get("/consent", (c) => consentPage(c));

const signedIn = createMiddleware<{ Variables: { caller: Caller } }>(async (c, next) => {
  // Only the header counts. A cookie would let another website act for someone who is signed in here.
  const authorization = c.req.header("authorization");
  const session = authorization && (await auth.api.getSession({ headers: new Headers({ authorization }) }));
  const caller = session && (await callerFor(session.user.id, "app"));
  if (!caller) return c.json({ error: "not_signed_in" }, 401);
  c.set("caller", caller);
  await next();
});

app.post("/v1/mcp-token", signedIn, async (c) => c.json(await appToken(c.get("caller").profileId)));

app.delete("/v1/account", signedIn, async (c) => {
  const id = c.get("caller").profileId;
  const { email } = await prisma.user.findUniqueOrThrow({ where: { id } });
  await prisma.$transaction([
    prisma.verification.deleteMany({ where: { identifier: { endsWith: email } } }),
    prisma.user.delete({ where: { id } }),
  ]);
  return c.body(null, 204);
});

app.get("/v1/tools", signedIn, (c) =>
  c.json({
    tools: toolsFor(c.get("caller")).map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: z.toJSONSchema(tool.input, { io: "input" }),
      outputSchema: z.toJSONSchema(resultSchema(tool)),
    })),
  }),
);

const STATUS = { unknown_tool: 404, not_found: 404, invalid_input: 400, limit_reached: 429 } as const;

app.post("/v1/tools/:name", signedIn, async (c) => {
  const input: unknown = await c.req.json().catch(() => undefined);
  try {
    return c.json(await callTool(c.req.param("name"), input, c.get("caller")));
  } catch (error) {
    if (error instanceof ToolError) return c.json({ error: error.code, message: error.message }, STATUS[error.code]);
    throw error;
  }
});

// Drawings of things such as a door or a tent, without a word about whose moment they are shown with. Open, so that the
// app can load them as any other picture.
app.get("/pictures/:kind/:name", async (c) => {
  const picture = await pictureFile(c.req.param("kind"), c.req.param("name"));
  if (!picture) return c.notFound();
  return c.body(picture.bytes, 200, { "Content-Type": picture.type, "Cache-Control": "public, max-age=604800" });
});

app.route("/admin", admin);

// The form on the website, sent here by its web server. It answers with a page, so the site needs no script.
const WINDOW = 10 * 60 * 1000;
const recent = new Map<string, number[]>();

function tooMany(ip: string): boolean {
  const since = Date.now() - WINDOW;
  for (const [key, times] of recent) if (!times.some((t) => t > since)) recent.delete(key);
  const times = (recent.get(ip) ?? []).filter((t) => t > since);
  recent.set(ip, [...times, Date.now()]);
  return times.length >= 5;
}

app.post("/waitlist", async (c) => {
  const email = z.email().max(254).safeParse(String((await c.req.parseBody()).email ?? "").trim().toLowerCase());
  if (!email.success || tooMany(clientIp(c))) return c.redirect(`${SITE_URL}/try-again`, 303);

  const { count } = await prisma.waitlistEntry.createMany({ data: { email: email.data }, skipDuplicates: true });
  // Being on the list matters more than the email about it, so a failed one doesn't fail the form.
  if (count) await sendWaitlistWelcome(email.data).catch((error: Error) => console.error("waitlist email:", error.message));
  // The same page either way, so the form can't be used to find out who is on the list.
  return c.redirect(`${SITE_URL}/joined`, 303);
});
