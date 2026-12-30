import { type Teen, prisma } from "@camic/db";

const PRONOUNS: Record<string, string> = { Girl: "she", Boy: "he" };

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Keeps what the parent calls their teens from the AI provider, and puts it back in what comes out.
 * The case has to match, since "Bear" is a nickname and "bear" is a verb.
 */
export function maskFor(teens: Pick<Teen, "nickname" | "identity">[]) {
  // The longest first, so that "Little Bear" isn't cut in half by "Bear".
  const masks = teens.map((teen, i) => ({ ...teen, mask: `[teen ${i + 1}]` })).sort((a, b) => b.nickname.length - a.nickname.length);
  return {
    hide: (text: string) => masks.reduce((t, { nickname, mask }) => t.replace(new RegExp(`(?<![\\p{L}\\d])${escaped(nickname)}(?![\\p{L}\\d])`, "gu"), mask), text),
    show: (text: string) => masks.reduce((t, { nickname, mask }) => t.replaceAll(mask, () => nickname), text),
    /** Only the word for them. Age and identity stay here. */
    teens: masks.map(({ identity, mask }) => ({ called: mask, pronoun: PRONOUNS[identity ?? ""] ?? "they" })),
  };
}
export type Mask = ReturnType<typeof maskFor>;

/** What the AI mustn't see is every nickname, also of the teens that this isn't about. */
export const maskOf = async (profileId: string): Promise<Mask> => maskFor(await prisma.teen.findMany({ where: { profileId }, orderBy: { createdAt: "asc" } }));
