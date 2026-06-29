import { Hono } from "hono";
import { registry } from "../tools/registry.js";
import { identityMiddleware } from "../middleware/identity.js";
import { saveToolHistory } from "../db/history.js";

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

  const env: Record<string, unknown> = {};
  if (c.env.DB) env["DB"] = c.env.DB;
  if (identity) env["identity"] = identity;

  const result = await registry.invoke(id, { args: body.args ?? {}, env });

  if (result.success && identity && c.env.DB) {
    await saveToolHistory(c.env.DB, identity, id, body.args ?? {}, result.data);
  }

  const status = result.success ? 200 : 400;
  return c.json(result, status);
});
