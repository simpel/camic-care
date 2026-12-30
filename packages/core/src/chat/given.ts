import { type Teen, prisma } from "@camic/db";
import { findPatterns } from "../patterns.ts";
import { HOPES, Hope, Preferences, TOO_MANY, styleFrom } from "../preferences.ts";

/** What we know about the parent before a question is asked. Kept from the AI, except for the style. */
export type Given = {
  teens: Pick<Teen, "id" | "nickname">[];
  /** They have never told a moment. */
  isFirst: boolean;
  /** In words, such as "fewer fights". */
  hope: string | undefined;
  hasGoals: boolean;
  /** What keeps coming back, in full sentences. */
  patterns: string[];
  /** What they mentioned earlier and have come back to. */
  mentioned: string | undefined;
  /** They said that the last chat had too many questions. */
  wantsFewer: boolean;
  style: string[];
};

export const NOTHING: Given = { teens: [], isFirst: false, hope: undefined, hasGoals: false, patterns: [], mentioned: undefined, wantsFewer: false, style: [] };

export async function givenFor(profileId: string): Promise<Given> {
  const [profile, teens, moments, goals, fit, patterns] = await Promise.all([
    prisma.profile.findUniqueOrThrow({ where: { id: profileId } }),
    prisma.teen.findMany({ where: { profileId }, orderBy: { createdAt: "asc" }, select: { id: true, nickname: true } }),
    prisma.moment.count({ where: { profileId } }),
    prisma.goal.count({ where: { profileId, closedAt: null } }),
    prisma.chatTurn.findFirst({ where: { key: "fit", answer: { not: null }, chat: { profileId } }, orderBy: { createdAt: "desc" } }),
    findPatterns(profileId),
  ]);
  const hope = Hope.safeParse(profile.hopes[0]);
  const latestFit = fit?.answer ?? undefined;
  return {
    teens,
    isFirst: moments === 0,
    hope: hope.success ? HOPES[hope.data] : undefined,
    hasGoals: goals > 0,
    patterns: patterns.slice(0, 3).map((p) => p.text),
    mentioned: undefined,
    wantsFewer: latestFit === TOO_MANY,
    style: styleFrom(Preferences.parse(profile), latestFit),
  };
}
