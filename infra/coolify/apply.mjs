import { buildPlan, formatPlan } from "./plan.mjs";

/** Writes the plan, then reads everything back: a field Coolify accepts and
 * ignores would otherwise look applied. */
export async function applyPlan(client, config, plan) {
  if (plan.app.length > 0) {
    await client.updateApp(Object.fromEntries(plan.app.map(({ field, to }) => [field, to])));
  }
  for (const task of plan.tasks) {
    if (task.action === "create") await client.createTask(task.body);
    else await client.updateTask(task.uuid, task.body);
  }
  const after = buildPlan(config, await client.read());
  if (after.hasChanges) throw new Error(`Coolify didn't keep every change:\n${formatPlan({ ...after, warnings: [] })}`);
}
