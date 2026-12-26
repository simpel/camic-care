// node infra/coolify/run.mjs plan    show what differs, change nothing
// node infra/coolify/run.mjs apply   make Coolify match config.mjs
//
// Needs COOLIFY_URL, COOLIFY_TOKEN and COOLIFY_APP_UUID.
import { appendFileSync } from "node:fs";
import { applyPlan } from "./apply.mjs";
import { createClient } from "./client.mjs";
import * as config from "./config.mjs";
import { buildPlan, formatPlan } from "./plan.mjs";

const action = process.argv[2];
if (action !== "plan" && action !== "apply") {
  console.error("Usage: node infra/coolify/run.mjs plan|apply");
  process.exit(1);
}
const missing = ["COOLIFY_URL", "COOLIFY_TOKEN", "COOLIFY_APP_UUID"].filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Not set: ${missing.join(", ")}`);
  process.exit(1);
}

function report(title, text) {
  console.log(`${title}\n${text}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${title}\n\n\`\`\`\n${text}\n\`\`\`\n`);
  }
}

try {
  const client = createClient({
    url: process.env.COOLIFY_URL,
    token: process.env.COOLIFY_TOKEN,
    appUuid: process.env.COOLIFY_APP_UUID,
  });
  const plan = buildPlan(config, await client.read());
  report("Plan", formatPlan(plan));
  if (action === "apply" && plan.hasChanges) {
    await applyPlan(client, config, plan);
    report("Applied", "Coolify now matches the config. App settings take effect on the next deployment.");
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
