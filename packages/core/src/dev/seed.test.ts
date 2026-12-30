import { prisma } from "@camic/db";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { callerFor } from "../caller.ts";
import { callTool } from "../tools/index.ts";
import { PEOPLE, type Person } from "./people.ts";
import { seed } from "./seed.ts";

beforeAll(async () => {
  // Twice, since it has to work on a database that already has them.
  await seed();
  await seed();
}, 60_000);
afterEach(() => void vi.unstubAllEnvs());

const home = async ({ id }: Person) => {
  const result = await callTool("home_get", {}, (await callerFor(id, "app"))!);
  return result.status === "ok" ? result.data : null;
};

it("each person shows a different side of Home", async () => {
  expect(await home(PEOPLE.nina)).toMatchObject({ paused: false, question: null, moments: [], goals: [] });
  expect(await home(PEOPLE.ellen)).toMatchObject({ question: { about: "chat", title: "Slammed the door" }, step: { title: expect.any(String) }, lookingFor: { count: 1 } });
  expect(await home(PEOPLE.johan)).toMatchObject({ question: { about: "look_back" }, goals: [{ ratings: [{ value: 2 }, { value: 4 }] }] });
  expect(await home(PEOPLE.sam)).toMatchObject({ paused: true });

  const maria = await home(PEOPLE.maria);
  expect(maria).toMatchObject({ question: { about: "moment", label: "Snapped when I asked about school" }, step: { title: expect.any(String) }, laters: [{ title: "She wants to quit handball after…" }] });
  expect((maria!.goals as object[]).length).toBe(2);
  const keys = (list: unknown) => (list as { key: string }[]).map(({ key }) => key.split(":")[0]);
  expect(keys(maria!.patterns)).toEqual(expect.arrayContaining(["lighter", "after_school", "screen", "evening"]));
  expect(keys(maria!.learned)).toEqual(["nearby", "waited"]);
});

it.each([
  ["a database somewhere else", "DATABASE_URL", "postgresql://camic:x@db:5432/camic_care"],
  ["production", "NODE_ENV", "production"],
])("never touches %s", async (_where, name, value) => {
  const before = await prisma.user.findUniqueOrThrow({ where: { id: PEOPLE.nina.id } });
  vi.stubEnv(name, value);
  await expect(seed()).rejects.toThrow("your own computer");
  expect(await prisma.user.findUniqueOrThrow({ where: { id: PEOPLE.nina.id } })).toEqual(before);
});
