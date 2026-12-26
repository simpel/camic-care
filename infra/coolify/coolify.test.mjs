import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { applyPlan } from "./apply.mjs";
import { createClient } from "./client.mjs";
import * as realConfig from "./config.mjs";
import { buildPlan, formatPlan } from "./plan.mjs";

// Fixed, so turning the task on in the real config doesn't break these.
const config = {
  ...realConfig,
  scheduledTasks: realConfig.scheduledTasks.map((task) => ({ ...task, enabled: false })),
};

const repoFile = (path) => new URL(`../../${path}`, import.meta.url);

/** Coolify exactly as the config wants it. */
function matching() {
  const variable = (key, is_buildtime) => ({ key, is_preview: false, is_buildtime, is_runtime: true });
  return {
    app: { uuid: "a", ...config.app, pre_deployment_command: null },
    tasks: config.scheduledTasks.map((task, i) => ({ uuid: `t${i}`, ...task })),
    env: [
      ...config.env.build.required.map((key) => variable(key, true)),
      ...config.env.runtime.required.map((key) => variable(key, false)),
    ],
  };
}

test("a matching app has nothing to change or to say", () => {
  const plan = buildPlan(config, matching());
  assert.equal(plan.hasChanges, false);
  assert.deepEqual(plan.warnings, []);
  assert.equal(formatPlan(plan), "No changes.");
});

test("numbers as strings and booleans as 0 or 1 are not changes", () => {
  const live = matching();
  live.app.ports_exposes = 3000;
  live.app.health_check_enabled = 1;
  live.tasks[0].timeout = "900";
  live.tasks[0].enabled = 0;
  assert.equal(buildPlan(config, live).hasChanges, false);
});

test("only what differs is written", () => {
  const live = matching();
  live.app.git_branch = "preview";
  live.tasks[0].timeout = 300;
  const plan = buildPlan(config, live);
  assert.deepEqual(plan.app, [{ field: "git_branch", from: "preview", to: "main" }]);
  assert.deepEqual(plan.tasks[0].body, { timeout: 900 });
});

test("a field Coolify didn't return is never written", () => {
  const live = matching();
  delete live.app.build_pack;
  const plan = buildPlan(config, live);
  assert.equal(plan.hasChanges, false);
  assert.match(plan.warnings.join(), /build_pack/);
});

test("a missing task is created, an unknown or doubled one is left alone", () => {
  assert.equal(buildPlan(config, { ...matching(), tasks: [] }).tasks[0].action, "create");
  const [task] = matching().tasks;
  const plan = buildPlan(config, { ...matching(), tasks: [task, { ...task, uuid: "x" }, { uuid: "y", name: "other" }] });
  assert.equal(plan.hasChanges, false);
  assert.equal(plan.warnings.length, 2);
});

test("a hidden task command is reported, not taken for a change", () => {
  const live = matching();
  delete live.tasks[0].command;
  const plan = buildPlan(config, live);
  assert.equal(plan.hasChanges, false);
  assert.match(plan.warnings.join(), /can't see its command/);
});

test("environment problems are reported by name", () => {
  const live = matching();
  live.env = live.env.filter((v) => v.key !== "CRON_SECRET");
  live.env.find((v) => v.key === "DATABASE_URL").is_buildtime = true;
  live.env.push({ key: "VERCEL_ENV" }, { key: "SURPRISE" }, { key: "PREVIEW_ONLY", is_preview: true });
  assert.deepEqual(buildPlan(config, live).warnings, [
    "CRON_SECRET is missing.",
    "DATABASE_URL is a runtime secret but is available during the build.",
    "VERCEL_ENV must not be set.",
    "SURPRISE isn't in the config. Add its name or remove it.",
  ]);
});

function fakeCoolify(live, { keep = true } = {}) {
  const calls = [];
  const fetch = async (url, { method, body, headers }) => {
    const path = url.split("/applications/a")[1];
    calls.push({ method, path, body: body && JSON.parse(body), headers });
    if (method === "PATCH" && keep) Object.assign(path ? live.tasks[0] : live.app, JSON.parse(body));
    const data = { "": live.app, "/scheduled-tasks": live.tasks, "/envs": live.env }[path] ?? {};
    return Response.json(data);
  };
  const client = createClient({ url: "https://coolify.example", token: "secret-token", appUuid: "a", fetch });
  return { client, calls };
}

test("apply writes the difference and checks that it stuck", async () => {
  const live = matching();
  live.app.git_branch = "preview";
  live.tasks[0].enabled = true;
  const { client, calls } = fakeCoolify(live);
  await applyPlan(client, config, buildPlan(config, await client.read()));
  assert.deepEqual(
    calls.filter((c) => c.method !== "GET").map(({ method, path, body }) => ({ method, path, body })),
    [
      { method: "PATCH", path: "", body: { git_branch: "main" } },
      { method: "PATCH", path: "/scheduled-tasks/t0", body: { enabled: false } },
    ],
  );
});

test("apply fails when Coolify ignores a change", async () => {
  const live = matching();
  live.app.git_branch = "preview";
  const { client } = fakeCoolify(live, { keep: false });
  await assert.rejects(applyPlan(client, config, buildPlan(config, await client.read())), /didn't keep every change/);
});

test("values of environment variables are dropped on read", async () => {
  const live = matching();
  live.env[0] = { ...live.env[0], value: "hunter2", real_value: "hunter2" };
  const { client } = fakeCoolify(live);
  assert.ok(!JSON.stringify((await client.read()).env).includes("hunter2"));
});

test("an error names the rejected fields, never what was sent or received", async () => {
  const fetch = async () =>
    Response.json({ message: "Validation failed.", errors: { git_branch: ["hunter2 is wrong"] } }, { status: 422 });
  const client = createClient({ url: "https://coolify.example", token: "secret-token", appUuid: "a", fetch });
  await assert.rejects(client.updateApp({}), (err) => {
    assert.match(err.message, /422 \(Validation failed\., fields: git_branch\)/);
    assert.doesNotMatch(err.message, /hunter2|secret-token/);
    return true;
  });
});

test("the token is never sent over http", () => {
  assert.throws(() => createClient({ url: "http://coolify.example", token: "t", appUuid: "a" }), /https/);
});

test("the config matches the repo", () => {
  const dockerfile = readFileSync(repoFile(config.app.dockerfile_location.slice(1)), "utf8");
  assert.ok(dockerfile.includes(`EXPOSE ${config.app.ports_exposes}`));
  const build = [...config.env.build.required, ...config.env.build.optional];
  for (const [, arg] of dockerfile.matchAll(/^ARG (\w+)/gm)) assert.ok(build.includes(arg), `${arg} isn't in env.build`);
  assert.ok(existsSync(repoFile(`apps/web/app${config.app.health_check_path}/route.ts`)));
  for (const { command } of config.scheduledTasks) assert.ok(existsSync(repoFile(command.split(" ")[1])));
});
