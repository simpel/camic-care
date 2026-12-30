import { EVAL_NAMES, PromptError, SaveDraft, aiUse, evalResults, evalSets, goLive, promptIn, promptList, saveDraft, startEval } from "@camic/core";
import { prisma } from "@camic/db";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { validator } from "hono/validator";
import { z } from "zod";
import { auth } from "./auth.ts";
import { inviteEmail, sendInvites } from "./email.ts";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const PAGE = 50;

/** Read on every call, so taking someone off the list works at once. Empty means nobody. */
export const admins = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);

const adminsOnly = createMiddleware(async (c, next) => {
  // Only the header counts, as for the tools: a cookie would let another website act for the admin.
  const authorization = c.req.header("authorization");
  const signedIn = authorization && (await auth.api.getSession({ headers: new Headers({ authorization }) }));
  // The app stays signed in for half a year. That is too long for a key to everyone's addresses.
  if (!signedIn || Date.now() - signedIn.session.createdAt.getTime() > WEEK) return c.json({ error: "not_signed_in" }, 401);
  if (!signedIn.user.emailVerified || !admins().includes(signedIn.user.email.toLowerCase())) return c.json({ error: "not_admin" }, 403);
  await next();
});

/** Checks what came in and gives the site's client its types. */
const checked = <T extends "json" | "query" | "param", S extends z.ZodType>(target: T, schema: S) =>
  validator(target, (value, c) => {
    const input = schema.safeParse(value);
    return input.success ? (input.data as z.output<S>) : c.json({ error: "invalid_input" }, 400);
  });

const Email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const Find = z.object({
  search: z.string().trim().toLowerCase().max(254).default(""),
  show: z.enum(["all", "waiting", "invited"]).default("all"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
const Name = z.object({ name: z.enum(EVAL_NAMES) });
const COLUMNS = { id: true, email: true, createdAt: true, invitedAt: true } as const;
const OLDEST_FIRST = [{ createdAt: "asc" }, { id: "asc" }] as const;

/**
 * What the owner does in the admin on the website. Not tools: these are never for the app or the MCP service, and they
 * hold nothing that people have written in the app.
 */
export const admin = new Hono()
  .onError((error, c) => {
    if (error instanceof PromptError) return c.json({ error: error.code }, error.code === "not_found" ? 404 : 409);
    throw error;
  })
  .use(adminsOnly)
  .get("/waitlist", checked("query", Find), async (c) => {
    const { search, show, page } = c.req.valid("query");
    const where = { email: { contains: search }, ...(show !== "all" && { invitedAt: show === "waiting" ? null : { not: null } }) };
    const [entries, matching, total, invited] = await Promise.all([
      prisma.waitlistEntry.findMany({ where, select: COLUMNS, orderBy: [...OLDEST_FIRST], skip: (page - 1) * PAGE, take: PAGE }),
      prisma.waitlistEntry.count({ where }),
      prisma.waitlistEntry.count(),
      prisma.waitlistEntry.count({ where: { invitedAt: { not: null } } }),
    ]);
    return c.json({ entries, pages: Math.max(1, Math.ceil(matching / PAGE)), total, invited, invite: inviteEmail() });
  })
  .get("/waitlist/everyone", async (c) => c.json({ entries: await prisma.waitlistEntry.findMany({ select: COLUMNS, orderBy: [...OLDEST_FIRST] }) }))
  .post("/waitlist", checked("json", z.object({ emails: z.array(z.string()).min(1).max(5000) })), async (c) => {
    const emails = new Set<string>();
    const invalid: string[] = [];
    for (const raw of c.req.valid("json").emails) {
      const email = Email.safeParse(raw);
      if (email.success) emails.add(email.data);
      else invalid.push(raw);
    }
    const { count } = await prisma.waitlistEntry.createMany({ data: [...emails].map((email) => ({ email })), skipDuplicates: true });
    return c.json({ added: count, already: emails.size - count, invalid });
  })
  .post("/waitlist/invite", checked("json", z.object({ ids: z.array(z.string()).min(1).max(PAGE), again: z.boolean().default(false) })), async (c) => {
    if (!inviteEmail()) return c.json({ error: "no_invite_url" }, 409);
    const { ids, again } = c.req.valid("json");
    const found = await prisma.waitlistEntry.findMany({ where: { id: { in: ids }, ...(!again && { invitedAt: null }) } });

    // Marked before sending, and only if nothing has changed since: two clicks must not send two emails.
    const invitedAt = new Date();
    const mine: typeof found = [];
    for (const entry of found) {
      const { count } = await prisma.waitlistEntry.updateMany({ where: { id: entry.id, invitedAt: entry.invitedAt }, data: { invitedAt } });
      if (count) mine.push(entry);
    }
    if (!mine.length) return c.json({ invited: 0 });

    try {
      await sendInvites(mine.map((entry) => entry.email));
    } catch (error) {
      await prisma.$transaction(mine.map((entry) => prisma.waitlistEntry.updateMany({ where: { id: entry.id }, data: { invitedAt: entry.invitedAt } })));
      console.error("invitations:", (error as Error).message);
      return c.json({ error: "not_sent" }, 502);
    }
    return c.json({ invited: mine.length });
  })
  .get("/ai", checked("query", z.object({ days: z.coerce.number().int().min(1).max(366).default(30) })), async (c) => c.json(await aiUse(c.req.valid("query").days)))
  .get("/evals", async (c) => c.json({ sets: await evalSets() }))
  .get("/evals/:id", checked("param", z.object({ id: z.string() })), async (c) => {
    const run = await evalResults(c.req.valid("param").id);
    return run ? c.json(run) : c.json({ error: "not_found" }, 404);
  })
  // Answers right away. A run takes up to a few minutes, and the admin looks again while it does.
  .post("/evals", checked("json", z.object({ set: z.enum(EVAL_NAMES), versionId: z.string().optional() })), async (c) => {
    const { set, versionId } = c.req.valid("json");
    const run = await startEval(set, versionId);
    if (typeof run === "string") return c.json({ error: run }, 409);
    run.done.catch((error: Error) => console.error("eval:", error.name));
    return c.json({ id: run.id }, 201);
  })
  .get("/prompts", async (c) => c.json({ prompts: await promptList() }))
  .get("/prompts/:name", checked("param", Name), async (c) => c.json(await promptIn(c.req.valid("param").name)))
  .post("/prompts/:name", checked("param", Name), checked("json", SaveDraft), async (c) => c.json(await saveDraft(c.req.valid("param").name, c.req.valid("json")), 201))
  // null puts the text in the code back.
  .post("/prompts/:name/live", checked("param", Name), checked("json", z.object({ versionId: z.string().nullable() })), async (c) => {
    await goLive(c.req.valid("param").name, c.req.valid("json").versionId);
    return c.json({ done: true });
  })
  // One at a time on purpose: nothing here can empty the list.
  .delete("/waitlist/:id", checked("param", z.object({ id: z.string() })), async (c) => {
    const { count } = await prisma.waitlistEntry.deleteMany({ where: { id: c.req.valid("param").id } });
    return c.json({ removed: count });
  });

export type Admin = typeof admin;
