import { prisma } from "@camic/db";
import { z } from "zod";
import { MARKETS } from "../markets.ts";
import { Hope, Preferences } from "../preferences.ts";
import { type Caller, defineTool } from "../tool.ts";

const ProfileOut = z.object({
  role: z.enum(["parent", "teen"]),
  market: z.enum(MARKETS).nullable(),
  aiAgreed: z.boolean().describe("Whether what they write may be sent to an AI provider"),
  hopes: z.array(Hope).describe("What they would like help with, the most important first"),
  hopeNote: z.string().nullable().describe("The same, in their own words"),
  ...Preferences.shape,
});

async function profileOf({ profileId, role, market, aiAgreed }: Caller): Promise<z.input<typeof ProfileOut>> {
  const { hopes, hopeNote, tone, startsWith, questions } = await prisma.profile.findUniqueOrThrow({ where: { id: profileId } });
  return { role, market, aiAgreed, hopes: z.array(Hope).parse(hopes), hopeNote, ...Preferences.parse({ tone, startsWith, questions }) };
}

export const profileGet = defineTool({
  name: "profile_get",
  description: "Whether the account belongs to a parent or a teen, their country, whether they have agreed to AI, and how they want Camic to talk with them.",
  access: { channels: ["app"], roles: ["parent", "teen"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: ProfileOut,
  run: async (_input, caller) => profileOf(caller),
});

export const profileUpdate = defineTool({
  name: "profile_update",
  description:
    "Sets the country, which decides the help lines and tools, whether they agree that what they write is sent to an AI provider, what they would like help with, or how Camic talks with them. What is left out stays as it was.",
  access: { channels: ["app"], roles: ["parent", "teen"], markets: "all" },
  readOnly: false,
  input: z.object({
    market: z.enum(MARKETS).optional(),
    aiAgreed: z.boolean().optional(),
    hopes: z.array(Hope).max(4).optional(),
    hopeNote: z.string().trim().min(1).max(200).nullable().optional(),
    ...Preferences.partial().shape,
  }),
  output: ProfileOut,
  async run({ market, aiAgreed, ...changes }, caller) {
    // Agreeing again keeps the first date.
    const agreed = aiAgreed === undefined || aiAgreed === caller.aiAgreed ? {} : { aiAgreedAt: aiAgreed ? new Date() : null };
    await prisma.profile.update({ where: { id: caller.profileId }, data: { market, ...agreed, ...changes } });
    return profileOf({ ...caller, market: market ?? caller.market, aiAgreed: aiAgreed ?? caller.aiAgreed });
  },
});

const day = (date: Date) => date.toISOString().slice(0, 10);

export const profileDownload = defineTool({
  name: "profile_download",
  description: "Everything the parent has written, as one text to keep.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: z.object({ text: z.string() }),
  async run(_input, { profileId }) {
    const oldestFirst = { orderBy: { createdAt: "asc" } } as const;
    const teens = { select: { nickname: true } };
    const profile = await prisma.profile.findUniqueOrThrow({
      where: { id: profileId },
      include: {
        teens: oldestFirst,
        moments: { ...oldestFirst, include: { teens, followUps: oldestFirst } },
        goals: { ...oldestFirst, include: { teens, followUps: oldestFirst, ratings: { orderBy: { ratedAt: "asc" } } } },
        chats: { ...oldestFirst, include: { teens, turns: { orderBy: { index: "asc" } } } },
        laters: oldestFirst,
      },
    });
    const about = (list: { nickname: string }[]) => (list.length ? `About: ${list.map((t) => t.nickname).join(", ")}` : null);
    const line = (label: string, text: string | null | undefined) => (text ? `${label}: ${text}` : null);
    const followed = (list: { happened: string; note: string; createdAt: Date }[]) => list.map((f) => `Afterwards, ${day(f.createdAt)}: ${f.happened}. ${f.note}`);
    const part = (title: string, items: (string | null)[][]) => (items.length ? [`# ${title}`, ...items.map((lines) => lines.filter((l) => l !== null).join("\n"))] : []);
    const text = [
      ...part("Your teens", profile.teens.map((t) => [t.nickname, line("Age", t.age && { from13to15: "13 to 15", from16to17: "16 to 17", other: "Another age" }[t.age]), line("Identifies as", t.identity)])),
      ...part("What you'd like help with", [...profile.hopes, profile.hopeNote].flatMap((h) => (h ? [[h.replaceAll("_", " ")]] : []))),
      ...part("Moments", profile.moments.map((m) => [`## ${m.title}, ${day(m.happenedOn)}`, about(m.teens), m.whatHappened, line("First it felt like", m.firstFeeling), line("It could also be", m.otherAngle), line("Your step", m.step), ...followed(m.followUps)])),
      ...part("Goals", profile.goals.map((g) => [`## ${g.title}`, about(g.teens), line("First step", g.step), line("How close, 0 to 10", g.ratings.map((r) => `${r.value} (${day(r.ratedAt)})`).join(", ")), line("Finished", g.closedAt && day(g.closedAt)), ...followed(g.followUps)])),
      ...part("Mentioned, for later", profile.laters.map((l) => [l.title, l.whatHappened])),
      ...part("Chats", profile.chats.map((c) => [`## ${c.title}, ${day(c.createdAt)}`, about(c.teens), c.whatHappened, ...c.turns.flatMap((t) => [`Camic: ${t.lines.join(" ")}`, line("You", t.answer)])])),
    ].join("\n\n");
    return { text: text || "There is nothing here yet." };
  },
});
