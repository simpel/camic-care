import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

/** Serves the site the way nginx.conf.template does in production. */
const app = new Hono();
app.post("/waitlist", (c) => fetch(`${process.env.API_URL}/waitlist`, { method: "POST", redirect: "manual", body: c.req.raw.body, headers: c.req.raw.headers, duplex: "half" }));
app.use(serveStatic({ root: "./public", rewriteRequestPath: (path) => (path === "/" || path.includes(".") ? path : `${path}.html`) }));

serve({ fetch: app.fetch, port: 3002 }, () => console.log("site listens on 3002"));
