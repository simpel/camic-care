import { prisma } from "@camic/db";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MODELS, evalRun, inUse } from "./ai/live.ts";
import { EVALS } from "./evals/index.ts";
import { goLive, promptIn, saveDraft } from "./prompts.ts";

const inCode = { rules: EVALS.name.rules, model: MODELS[0] };
const text = "Give what happened a short name. Never use a person's name in it, and never judge anyone.";
const draft = (rules = text) => saveDraft("name", { rules, model: "gpt-6.1-terra", note: "Shorter" });

/** An eval of a version, where the last cases failed. */
const tried = (draftId: string, failed: number, startedAt = new Date()) =>
  prisma.evalRun.create({
    data: { set: "name", version: "", model: "", cases: EVALS.name.cases.length, draftId, startedAt, finishedAt: startedAt, results: { create: EVALS.name.cases.map(({ id }, i) => ({ caseId: id, passed: i >= failed, got: "" })) } },
  });

beforeEach(async () => {
  // Their evals go with them. Other tests run at the same time, so only what is used here.
  await prisma.promptVersion.deleteMany({ where: { prompt: { in: ["name", "danger", "review"] } } });
});
afterEach(() => vi.restoreAllMocks());

it("uses a new text only once every case has passed, and goes back at once", async () => {
  const { id } = await draft();
  expect(await inUse("name", inCode.rules)).toEqual(inCode);
  await expect(goLive("name", id)).rejects.toMatchObject({ code: "not_passed" });
  await tried(id, 0, new Date(Date.now() - 1000));
  // The latest run counts.
  await tried(id, 1);
  await expect(goLive("name", id)).rejects.toMatchObject({ code: "not_passed" });
  await tried(id, 0, new Date(Date.now() + 1000));
  await goLive("name", id);
  expect(await inUse("name", inCode.rules)).toMatchObject({ rules: text, model: "gpt-6.1-terra" });

  await goLive("name", null);
  expect(await inUse("name", inCode.rules)).toEqual(inCode);
  // It has been in use, so a failed eval doesn't stop it from being used again.
  await tried(id, 1, new Date(Date.now() + 2000));
  await goLive("name", id);
  expect(await promptIn("name")).toMatchObject({ live: { id, rules: text }, codeMovedOn: false });
});

it("never changes the prompts that keep the others safe", async () => {
  for (const name of ["danger", "review"] as const) {
    await expect(saveDraft(name, { rules: text, model: "gpt-6-luna", note: "Softer" })).rejects.toMatchObject({ code: "locked" });
    await expect(goLive(name, null)).rejects.toMatchObject({ code: "locked" });
    // Not even with a row in the database.
    const version = await prisma.promptVersion.create({ data: { prompt: name, rules: text, model: "gpt-6-luna", note: "", codeVersion: "", publishedAt: new Date() } });
    await prisma.livePrompt.create({ data: { prompt: name, versionId: version.id } });
    expect(await inUse(name, "from the code")).toMatchObject({ rules: "from the code" });
    expect(await evalRun.run({ id: "", draft: version }, () => inUse(name, "from the code"))).toMatchObject({ rules: "from the code" });
  }
});

it("lets an eval try a draft that parents don't get", async () => {
  const { id } = await draft();
  const version = await prisma.promptVersion.findUniqueOrThrow({ where: { id } });
  expect(await evalRun.run({ id: "", draft: version }, () => inUse("name", inCode.rules))).toMatchObject({ rules: text });
  expect(await inUse("name", inCode.rules)).toEqual(inCode);
});

it("falls back on the text in the code", async () => {
  const { id } = await draft();
  await tried(id, 0);
  await goLive("name", id);
  await prisma.promptVersion.update({ where: { id }, data: { model: "one-we-removed" } });
  expect(await inUse("name", inCode.rules)).toEqual(inCode);

  await prisma.promptVersion.update({ where: { id }, data: { model: "gpt-6-luna" } });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(prisma.livePrompt, "findUnique").mockReturnValue(Promise.reject(new Error("down")) as never);
  expect(await inUse("name", inCode.rules)).toEqual(inCode);
});
