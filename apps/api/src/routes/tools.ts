import { Hono } from "hono";
import { registry } from "../tools/registry.js";

export const toolsRouter = new Hono();

toolsRouter.get("/", (c) => {
  return c.json({ tools: registry.list() });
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
  const result = await registry.invoke(id, { args: body.args ?? {} });
  const status = result.success ? 200 : 400;
  return c.json(result, status);
});
