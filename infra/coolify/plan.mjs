// Compares the config with what Coolify reports. No network and no writes, so
// all of it can be tested.

const isEmpty = (value) => value === null || value === undefined || value === "";

/** Coolify returns some numbers as strings, and some booleans as 0 or 1. */
function same(wanted, actual) {
  if (typeof wanted === "boolean") return !isEmpty(actual) && wanted === (actual === true || Number(actual) === 1);
  return !isEmpty(actual) && String(wanted) === String(actual);
}

/**
 * `changes` is what an apply writes, `warnings` what a person has to look at.
 * Neither ever holds an environment variable's value.
 */
export function buildPlan(config, live) {
  const warnings = [];
  const app = [];

  for (const [field, wanted] of Object.entries(config.app)) {
    // Not in the response at all: we don't know, so we don't write.
    if (!(field in live.app)) warnings.push(`${field}: Coolify didn't return it. Check it by hand.`);
    else if (!same(wanted, live.app[field])) app.push({ field, from: live.app[field], to: wanted });
  }
  for (const field of config.mustBeEmpty) {
    if (!(field in live.app)) warnings.push(`${field}: Coolify didn't return it. Check by hand that it is empty.`);
    else if (!isEmpty(live.app[field])) warnings.push(`${field} is set. It has to be empty.`);
  }

  const { tasks, taskWarnings } = planTasks(config.scheduledTasks, live.tasks);
  warnings.push(...taskWarnings, ...envWarnings(config.env, live.env));
  return { app, tasks, warnings, hasChanges: app.length > 0 || tasks.length > 0 };
}

function planTasks(wantedTasks, liveTasks) {
  const tasks = [];
  const taskWarnings = [];

  for (const wanted of wantedTasks) {
    const matches = liveTasks.filter((task) => task.name === wanted.name);
    if (matches.length > 1) {
      taskWarnings.push(`Scheduled task "${wanted.name}" exists ${matches.length} times. Delete the extra ones by hand.`);
      continue;
    }
    const [current] = matches;
    if (!current) {
      tasks.push({ action: "create", name: wanted.name, body: wanted });
      continue;
    }
    const body = {};
    for (const [field, value] of Object.entries(wanted)) {
      // Coolify hides the command unless the token may read secrets.
      if (field === "command" && isEmpty(current.command)) {
        taskWarnings.push(`Scheduled task "${wanted.name}": this token can't see its command. Check it by hand.`);
      } else if (!same(value, current[field])) body[field] = value;
    }
    if (Object.keys(body).length > 0) {
      tasks.push({ action: "update", name: wanted.name, uuid: current.uuid, current, body });
    }
  }

  const known = new Set(wantedTasks.map((task) => task.name));
  for (const task of liveTasks) {
    if (!known.has(task.name)) taskWarnings.push(`Scheduled task "${task.name}" isn't in the config. Add it or delete it by hand.`);
  }
  return { tasks, taskWarnings };
}

function envWarnings(wanted, liveEnv) {
  const warnings = [];
  const build = new Set([...wanted.build.required, ...wanted.build.optional]);
  const runtime = new Set([...wanted.runtime.required, ...wanted.runtime.optional]);
  const live = new Map(liveEnv.filter((v) => !v.is_preview).map((v) => [v.key, v]));

  for (const key of [...wanted.build.required, ...wanted.runtime.required]) {
    if (!live.has(key)) warnings.push(`${key} is missing.`);
  }
  for (const [key, variable] of live) {
    if (wanted.forbidden.includes(key)) warnings.push(`${key} must not be set.`);
    else if (build.has(key)) {
      if (variable.is_buildtime === false) warnings.push(`${key} has to be available during the build.`);
    } else if (runtime.has(key)) {
      if (variable.is_buildtime === true) warnings.push(`${key} is a runtime secret but is available during the build.`);
      if (variable.is_runtime === false) warnings.push(`${key} has to be available in the container.`);
    } else warnings.push(`${key} isn't in the config. Add its name or remove it.`);
  }
  return warnings;
}

export function formatPlan(plan) {
  const lines = [];
  const show = (value) => (isEmpty(value) ? "(empty)" : JSON.stringify(value));
  for (const { field, from, to } of plan.app) lines.push(`~ ${field}: ${show(from)} -> ${show(to)}`);
  for (const task of plan.tasks) {
    lines.push(`${task.action === "create" ? "+" : "~"} scheduled task "${task.name}"`);
    for (const [field, value] of Object.entries(task.body)) {
      if (field === "name") continue;
      lines.push(`    ${field}: ${task.current ? `${show(task.current[field])} -> ` : ""}${show(value)}`);
    }
  }
  if (lines.length === 0) lines.push("No changes.");
  if (plan.warnings.length > 0) lines.push("", "Needs a person:", ...plan.warnings.map((w) => `! ${w}`));
  return lines.join("\n");
}
