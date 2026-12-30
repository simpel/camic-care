import { type Teen, prisma } from "@camic/db";
import { z } from "zod";
import { type Access, ToolError, defineTool } from "../tool.ts";

const access: Access = { channels: ["app"], roles: ["parent"], markets: "all" };

/** How everything else says who it is about. */
export const TeenIds = z.array(z.string()).max(20).describe("Who it is about. Empty when the parent hasn't said");

export const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id);

/** To connect to something new, once we know that they are all this parent's. */
export async function ownTeens(ids: string[], profileId: string): Promise<{ connect: { id: string }[] }> {
  const found = await prisma.teen.findMany({ where: { id: { in: ids }, profileId }, select: { id: true } });
  if (found.length !== new Set(ids).size) throw new ToolError("not_found", "There is no teen with that id.");
  return { connect: found };
}

const About = {
  nickname: z.string().trim().min(1).max(30).describe("A word only the parent would recognise, not a name"),
  age: z.enum(["from13to15", "from16to17", "other"]).nullable(),
  identity: z.string().trim().min(1).max(40).nullable().describe('"Girl", "Boy", "Non-binary" or the parent\'s own words'),
};

const TeenOut = z.object({ id: z.string(), ...About, color: z.int().min(0).describe("Which of the app's colours marks them, counted round when there are more teens than colours") });

const toOut = ({ id, nickname, age, identity, color }: Teen) => ({ id, nickname, age, identity, color });

async function find(id: string, profileId: string): Promise<Teen> {
  const teen = await prisma.teen.findFirst({ where: { id, profileId } });
  if (!teen) throw new ToolError("not_found", "There is no teen with that id.");
  return teen;
}

export const teensList = defineTool({
  name: "teens_list",
  description: "Lists the teens the parent writes about, as the parent describes them.",
  access,
  readOnly: true,
  input: z.object({}),
  output: z.object({ teens: z.array(TeenOut) }),
  run: async (_input, { profileId }) => ({ teens: (await prisma.teen.findMany({ where: { profileId }, orderBy: { createdAt: "asc" } })).map(toOut) }),
});

export const teensAdd = defineTool({
  name: "teens_add",
  description: "Adds a teen the parent wants to write about.",
  access,
  readOnly: false,
  input: z.object({ nickname: About.nickname, age: About.age.default(null), identity: About.identity.default(null) }),
  output: z.object({ teen: TeenOut }),
  async run(input, { profileId }) {
    const colors = (await prisma.teen.findMany({ where: { profileId }, select: { color: true } })).map((t) => t.color);
    if (colors.length >= 20) throw new ToolError("limit_reached", "There is no room for more teens.");
    let color = 0;
    while (colors.includes(color)) color++;
    return { teen: toOut(await prisma.teen.create({ data: { ...input, profileId, color } })) };
  },
});

export const teensUpdate = defineTool({
  name: "teens_update",
  description: "Changes how the parent describes a teen. What is left out stays as it was.",
  access,
  readOnly: false,
  input: z.object({ teenId: z.string(), ...z.object(About).partial().shape }),
  output: z.object({ teen: TeenOut }),
  async run({ teenId, ...changes }, { profileId }) {
    await find(teenId, profileId);
    return { teen: toOut(await prisma.teen.update({ where: { id: teenId }, data: changes })) };
  },
});

export const teensRemove = defineTool({
  name: "teens_remove",
  description: "Removes a teen, and deletes for good the moments, chats and goals that are only about them.",
  access,
  readOnly: false,
  input: z.object({ teenId: z.string() }),
  output: z.object({ removed: z.boolean() }),
  async run({ teenId }, { profileId }) {
    await find(teenId, profileId);
    // What is also about another teen stays, without this one.
    const onlyThem = { profileId, teens: { some: { id: teenId }, every: { id: teenId } } };
    await prisma.$transaction([
      prisma.chat.deleteMany({ where: onlyThem }),
      prisma.moment.deleteMany({ where: onlyThem }),
      prisma.goal.deleteMany({ where: onlyThem }),
      prisma.later.deleteMany({ where: onlyThem }),
      prisma.teen.delete({ where: { id: teenId } }),
    ]);
    return { removed: true };
  },
});
