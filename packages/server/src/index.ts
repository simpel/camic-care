import { serve } from "@hono/node-server";
import * as Sentry from "@sentry/node";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";

export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The environment variable ${name} is not set.`);
  return value;
}

/**
 * Reports errors, and nothing about the person: since Sentry 11 everything that isn't switched off here is collected.
 * What people write must never end up in an error report, so never put user text in an error message either.
 */
function initSentry(service: string) {
  if (!process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    initialScope: { tags: { service } },
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
  });
}

/** What both services have in common: a health check, safe headers, a size limit, and errors that say nothing. */
export function createApp(): Hono {
  const app = new Hono();
  app.use(secureHeaders());
  app.use(bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.json({ error: "too_large" }, 413) }));
  app.get("/health", (c) => c.json({ ok: true }));
  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((error, c) => {
    Sentry.captureException(error);
    // The name only: a database error's message can quote what someone wrote.
    console.error(`${c.req.method} ${c.req.path}: ${error.name}`, error.stack?.split("\n").filter((line) => line.startsWith("    at ")).slice(0, 5).join("\n"));
    return c.json({ error: "server_error" }, 500);
  });
  return app;
}

export function start(service: string, app: Hono, defaultPort: number) {
  initSentry(service);
  const port = Number(process.env.PORT) || defaultPort;
  const server = serve({ fetch: app.fetch, port }, () => console.log(`${service} listens on ${port}`));
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => server.close(() => process.exit(0)));
}

/** The visitor's address. Our proxy sets the header and drops any a visitor sends. */
export const clientIp = (c: Context) => c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
