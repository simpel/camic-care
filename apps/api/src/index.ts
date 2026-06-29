import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import "./tools/hello-world.js";
import "./tools/reframing.js";
import "./tools/behavioral-activation.js";
import "./tools/free-association.js";
import "./tools/empty-chair.js";
import "./tools/values-clarification.js";
import "./tools/radical-acceptance.js";
import "./tools/systematic-desensitization.js";
import "./tools/body-scan.js";
import "./tools/grounding-techniques.js";
import "./tools/externalization.js";
import "./tools/miracle-question.js";
import "./tools/therapy-orchestrator.js";
import "./tools/progress-check-in.js";
import "./tools/explain-technique.js";

import { toolsRouter } from "./routes/tools.js";
import { openapiRouter } from "./routes/openapi.js";
import { methodsRouter } from "./routes/methods.js";
import toolsAdminRouter from "./routes/admin/tools.js";
import methodsAdminRouter from "./routes/admin/methods.js";
import analyticsRouter from "./routes/admin/analytics.js";
import schoolsAdminRouter from "./routes/admin/schools.js";
import categoriesAdminRouter from "./routes/admin/categories.js";
import mcpAuthRouter from "./routes/mcp-auth.js";
import historyRouter from "./routes/history.js";
import { authGuard } from "./middleware/authGuard.js";
import { createAuth } from "./auth.js";

export type Bindings = { DB: D1Database; BETTER_AUTH_SECRET: string; RESEND_API_KEY: string; COOKIE_DOMAIN?: string; WEB_ORIGIN?: string };

const app = new Hono<{ Bindings: Bindings }>();

app.use("*", logger());
app.use("*", cors({ origin: (origin) => origin, credentials: true }));

app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/tools", toolsRouter);
app.route("/openapi.json", openapiRouter);
app.route("/methods", methodsRouter);
app.route("/history", historyRouter);
app.route("/auth/mcp", mcpAuthRouter);
app.on(["GET", "POST"], ["/auth/*", "/api/auth/*"], (c) => {
  const baseURL = new URL(c.req.url).origin;
  return createAuth(c.env, baseURL).handler(c.req.raw);
});
app.use("/api/admin/tools", authGuard());
app.route("/api/admin/tools", toolsAdminRouter);
app.use("/api/admin/methods", authGuard());
app.route("/api/admin/methods", methodsAdminRouter);
app.use("/api/admin/analytics", authGuard());
app.route("/api/admin/analytics", analyticsRouter);
app.use("/api/admin/schools", authGuard());
app.route("/api/admin/schools", schoolsAdminRouter);
app.use("/api/admin/categories", authGuard());
app.route("/api/admin/categories", categoriesAdminRouter);

export default app;
