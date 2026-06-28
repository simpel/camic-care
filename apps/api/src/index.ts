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
import authRouter from "./routes/admin/auth.js";
import toolsAdminRouter from "./routes/admin/tools.js";
import analyticsRouter from "./routes/admin/analytics.js";
import { authGuard } from "./middleware/authGuard.js";

type Bindings = { DB?: D1Database };

const app = new Hono<{ Bindings: Bindings }>();

app.use("*", logger());
app.use("*", cors());

app.get("/health", (c) => c.json({ status: "ok" }));
app.route("/tools", toolsRouter);
app.route("/openapi.json", openapiRouter);
app.route("/methods", methodsRouter);
app.route("/api/admin/auth", authRouter);
app.use("/api/admin/tools", authGuard());
app.route("/api/admin/tools", toolsAdminRouter);
app.use("/api/admin/analytics", authGuard());
app.route("/api/admin/analytics", analyticsRouter);

export default app;
