import { Hono } from "hono";
import { registry } from "../tools/registry.js";

type Bindings = { DB?: D1Database };

export const toolsRouter = new Hono<{ Bindings: Bindings }>();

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

toolsRouter.post("/:id/invoke", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ args?: Record<string, unknown> }>();
  const env: Record<string, unknown> = {};
  if (c.env.DB) env["DB"] = c.env.DB;
  const result = await registry.invoke(id, { args: body.args ?? {}, env });
  const status = result.success ? 200 : 400;
  return c.json(result, status);
});
