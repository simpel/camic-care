import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { registry } from "../tools/registry.js";
import { identityMiddleware } from "../middleware/identity.js";
import { saveToolHistory } from "../db/history.js";
import { getDb, methods } from "@therapy/db";
import { renderTemplate } from "../lib/template.js";

type Bindings = { DB?: D1Database };
type Variables = { identity: import("../middleware/identity.js").Identity | null };

export const toolsRouter = new Hono<{ Bindings: Bindings; Variables: Variables }>();

toolsRouter.get("/", (c) => {
  const onlyPublic = c.req.query("public") === "true";
  const tools = onlyPublic ? registry.listPublic() : registry.list();
  return c.json({ tools });
});

toolsRouter.get("/:id", (c) => {
  const id = c.req.param("id");
  const tool = registry.get(id);
  if (!tool) {
    return c.json({ error: `Tool "${id}" not found` }, 404);
  }
  return c.json(tool.definition);
});

toolsRouter.post("/:id/invoke", identityMiddleware(), async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ args?: Record<string, unknown> }>();
  const identity = c.get("identity");

  // 1. Try in-memory registry first (existing TypeScript tools)
  const registryTool = registry.get(id);
  if (registryTool) {
    const env: Record<string, unknown> = {};
    if (c.env.DB) env["DB"] = c.env.DB;
    if (identity) env["identity"] = identity;

    const result = await registry.invoke(id, { args: body.args ?? {}, env });

    if (result.success && identity && c.env.DB) {
      await saveToolHistory(c.env.DB, identity, id, body.args ?? {}, result.data);
    }

    const status = result.success ? 200 : 400;
    return c.json(result, status);
  }

  // 2. Fall through to DB-driven method with a guide template
  if (!c.env.DB) {
    return c.json({ error: `Tool "${id}" not found` }, 404);
  }

  const db = getDb(c.env.DB);
  const method = await db.select().from(methods).where(eq(methods.id, id)).get();

  if (!method || !method.guide || method.enabled === 0) {
    return c.json({ error: `Tool "${id}" not found` }, 404);
  }

  const args = (body.args ?? {}) as Record<string, unknown>;
  const guide = renderTemplate(method.guide, args);

  const result = { toolId: id, success: true, data: { guide } };

  if (identity && c.env.DB) {
    await saveToolHistory(c.env.DB, identity, id, args, { guide });
  }

  return c.json(result, 200);
});
