import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import "./tools/hello-world.js";
import "./tools/reframing.js";

import { toolsRouter } from "./routes/tools.js";
import { openapiRouter } from "./routes/openapi.js";

const app = new Hono();

app.use("*", logger());
app.use("*", cors());

app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/tools", toolsRouter);
app.route("/openapi.json", openapiRouter);

export default app;
