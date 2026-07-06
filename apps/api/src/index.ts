import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import "./tools/therapy-orchestrator.js";
import "./tools/progress-check-in.js";
import "./tools/explain-technique.js";

import { openapiRouter } from "./routes/openapi.js";
import { toolsRouter } from "./routes/tools.js";
import { schoolsRouter } from "./routes/schools.js";
import toolsAdminRouter from "./routes/admin/tools.js";
import analyticsRouter from "./routes/admin/analytics.js";
import schoolsAdminRouter from "./routes/admin/schools.js";
import categoriesAdminRouter from "./routes/admin/categories.js";
import seedAdminRouter from "./routes/admin/seed.js";
import historyRouter from "./routes/history.js";
import meRouter from "./routes/me.js";
import { authGuard } from "./middleware/authGuard.js";
import { createAuth } from "./auth.js";

const app = new Hono<{ Bindings: Env }>();

app.use("*", logger());
app.use("*", (c, next) =>
  cors({
    origin: c.env.WEB_ORIGIN ?? 'http://localhost:4321',
    credentials: true,
  })(c, next)
);

app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/openapi.json", openapiRouter);
app.route("/tools", toolsRouter);
app.route("/schools", schoolsRouter);
app.route("/history", historyRouter);
app.route("/api/me", meRouter);
app.on(["GET", "POST"], ["/auth/*", "/api/auth/*"], (c) => {
  const baseURL = c.env.WEB_ORIGIN ?? new URL(c.req.url).origin;
  return createAuth(c.env, baseURL).handler(c.req.raw);
});
app.use("/api/admin/tools", authGuard());
app.route("/api/admin/tools", toolsAdminRouter);
app.use("/api/admin/analytics", authGuard());
app.route("/api/admin/analytics", analyticsRouter);
app.use("/api/admin/schools", authGuard());
app.route("/api/admin/schools", schoolsAdminRouter);
app.use("/api/admin/categories", authGuard());
app.route("/api/admin/categories", categoriesAdminRouter);
app.use("/api/admin/seed", authGuard());
app.route("/api/admin/seed", seedAdminRouter);

export default app;
