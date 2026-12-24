// Stands in for Vercel Cron when self-hosted. Coolify runs this inside the web
// container every 5 minutes (`*/5 * * * *`); it calls whichever routes in
// vercel.json fall due in that slot, so vercel.json stays the one schedule.
//
//   node apps/web/scripts/run-crons.mjs                 run what is due now
//   node apps/web/scripts/run-crons.mjs /api/cron/foo   run one now
//
// Exits non-zero if any job fails, which Coolify records and can notify on.
import { readFileSync } from "node:fs";
// Not fetch(): it gives up after 300s without headers, and these routes answer
// only when done.
import { request } from "node:http";
import { dueCrons } from "./cron-schedule.mjs";

const SLOT_MINUTES = 5;

const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error("CRON_SECRET is not set.");
  process.exit(1);
}

const { crons } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const only = process.argv[2];
const due = only ? crons.filter((cron) => cron.path === only) : dueCrons(crons, new Date(), SLOT_MINUTES);
if (only && due.length === 0) {
  console.error(`${only} is not in vercel.json.`);
  process.exit(1);
}

function run({ path }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const done = (ok, detail) => {
      console.log(`${ok ? "ok  " : "FAIL"} ${path} ${detail} (${Date.now() - started}ms)`);
      resolve(ok);
    };
    const req = request(
      { host: "127.0.0.1", port: process.env.PORT ?? 3000, path, headers: { authorization: `Bearer ${secret}` } },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (body += chunk));
        res.on("error", (error) => done(false, error.message));
        res.on("end", () => done(res.statusCode === 200, `${res.statusCode} ${body.slice(0, 300)}`));
      },
    );
    req.on("error", (error) => done(false, error.message));
    req.end();
  });
}

const results = await Promise.all(due.map(run));
if (results.includes(false)) process.exit(1);
