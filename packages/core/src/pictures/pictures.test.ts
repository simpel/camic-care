import { prisma } from "@camic/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NoAnswer, ask, draw } from "../ai/ask.ts";
import { maskOf } from "../chat/teens.ts";
import type { Caller } from "../tool.ts";
import { callTool } from "../tools/index.ts";
import { SCENES, THINGS, drawnFile, thingIn } from "./drawn.ts";
import { makePictures, pictureFile } from "./index.ts";
import { canBeDrawn } from "./make.ts";

vi.mock(import("../ai/ask.ts"), async (original) => ({ ...(await original()), ask: vi.fn(), draw: vi.fn() }));

const fine = { showsIt: true, hasPerson: false, hasText: false, couldUpset: false, pointsToSomeone: false, looksWrong: false };
let ai: { chosen: { thing: string | null; scene: string | null }; seen: typeof fine };

const parent: Caller = { profileId: "pictures-test", role: "parent", market: "GB", channel: "app", aiAgreed: false };
const other: Caller = { ...parent, profileId: "pictures-test-other" };

beforeEach(async () => {
  await prisma.picture.deleteMany();
  for (const { profileId: id } of [parent, other]) {
    await prisma.user.deleteMany({ where: { id } });
    await prisma.user.create({ data: { id, name: "", email: `${id}@core.example.com`, profile: { create: { role: "parent" } } } });
  }
  ai = { chosen: { thing: "guitar", scene: null }, seen: fine };
  vi.mocked(ask).mockReset().mockImplementation(async ({ schema, image }) => schema.parse(image ? ai.seen : ai.chosen));
  vi.mocked(draw).mockReset().mockImplementation(async () => new Uint8Array([1, 2, 3]));
});

/** They haven't agreed to AI, so that nothing is made in the background here. What makes the drawings is called on its own. */
async function moment(as: Caller, whatHappened: string, step?: string) {
  const result = await callTool("moments_add", { title: "One evening", whatHappened, happenedOn: "2026-12-20" }, as);
  if (result.status !== "ok") throw new Error("Expected the moment to be saved.");
  if (step) await prisma.moment.updateMany({ where: { profileId: as.profileId }, data: { step } });
}
const make = async (as: Caller) => makePictures(as.profileId, await maskOf(as.profileId));
async function picture(as: Caller) {
  const result = await callTool("moments_list", {}, as);
  return result.status === "ok" ? (result.data.moments as { picture: string | null }[])[0]!.picture : null;
}

it("every drawing we have a name for is there", async () => {
  for (const name of Object.keys(THINGS)) expect((await drawnFile("thing", name)).length).toBeGreaterThan(0);
  for (const name of Object.keys(SCENES)) expect((await drawnFile("scene", name)).length).toBeGreaterThan(0);
});

it("without AI, the first thing that is mentioned decides", () => {
  expect(thingIn("The slammed door", "It was about her phone")).toBe("door");
  expect(thingIn("One evening", "He was on his phone at dinner")).toBe("phone");
  expect(thingIn("One evening", "The carpet was a mess")).toBeNull();
});

describe("what can be drawn", () => {
  it.each(["guitar", "house keys", "football"])("a thing: %s", (name) => expect(canBeDrawn("thing", name)).toBe(true));
  it.each(["a crying girl", "kitchen knife", "pill bottle", "bathroom scales", "Emma", "a very long name of something", "rope", "12 candles", "[teen 1]"])("never: %s", (name) =>
    expect(canBeDrawn("thing", name)).toBe(false),
  );
});

describe("a new drawing", () => {
  it("is made from the chosen words only, and used again for the next parent", async () => {
    await callTool("teens_add", { nickname: "Bear" }, parent);
    await moment(parent, "Bear smashed the chords all night and I lost it");
    await make(parent);
    expect(await picture(parent)).toBe("http://localhost:3900/pictures/things/guitar");
    expect((await pictureFile("things", "guitar"))!.type).toBe("image/webp");
    const { prompt } = vi.mocked(draw).mock.calls[0]![0];
    expect(prompt).toContain("guitar");
    expect(prompt).not.toMatch(/Bear|chords/);
    expect(JSON.stringify(vi.mocked(ask).mock.calls.map(([question]) => question.data))).not.toContain("Bear");

    await moment(other, "He played all night");
    await make(other);
    expect(await picture(other)).toBe(await picture(parent));
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("isn't shown, or tried again, when the check says no", async () => {
    ai.seen = { ...fine, hasPerson: true };
    await moment(parent, "She played in the car");
    await make(parent);
    expect(await picture(parent)).toBe("http://localhost:3900/pictures/things/car");
    expect(await pictureFile("things", "guitar")).toBeNull();
    await moment(other, "He played");
    await make(other);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("is tried again later when the AI gave no answer", async () => {
    vi.mocked(draw).mockRejectedValueOnce(new NoAnswer("slow"));
    await moment(parent, "She played");
    await make(parent);
    expect(await picture(parent)).toBeNull();
    await make(parent);
    expect(await picture(parent)).toContain("guitar");
  });

  it("stops at the most we make in a day", async () => {
    await prisma.picture.createMany({ data: Array.from({ length: 100 }, (_, i) => ({ kind: "thing" as const, name: `thing ${i}` })) });
    await moment(parent, "She played");
    await make(parent);
    expect(draw).not.toHaveBeenCalled();
  });
});

it("a scene is only for a step, and one of ours is used as it is", async () => {
  ai.chosen = { thing: "door", scene: "living-room" };
  await moment(parent, "She slammed it");
  await make(parent);
  expect(await prisma.moment.findFirst({ where: { profileId: parent.profileId } })).toMatchObject({ thing: "door", scene: null });
  await moment(other, "She slammed it", "Sit in the same room for ten minutes");
  await make(other);
  expect(await prisma.moment.findFirst({ where: { profileId: other.profileId } })).toMatchObject({ thing: "door", scene: "living-room" });
  expect(draw).not.toHaveBeenCalled();
});

it("nothing is drawn, or asked, about something that may be dangerous", async () => {
  await moment(parent, "She threw up after dinner on purpose again");
  await make(parent);
  expect(await picture(parent)).toBeNull();
  expect(ask).not.toHaveBeenCalled();
});

it("only files that are drawings can be fetched", async () => {
  expect(await pictureFile("things", "../../../../package")).toBeNull();
  expect(await pictureFile("things", "toString")).toBeNull();
  expect(await pictureFile("wide", "calendar")).toBeNull();
});
