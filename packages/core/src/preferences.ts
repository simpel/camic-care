import { z } from "zod";

/** What a parent can ask for help with, and how a first chat says it back. */
export const HOPES = {
  fewer_fights: "fewer fights",
  understand: "to understand your teen better",
  talk_more: "to talk more",
  stay_calm: "to stay calm yourself",
} as const;

export const Hope = z.enum(Object.keys(HOPES) as [keyof typeof HOPES, ...(keyof typeof HOPES)[]]);

const STYLE = {
  gentle: "Gentle: soft, unhurried wording.",
  direct: "Straight to the point: short, plain sentences, without softening words.",
  listening: "When something is hard, first show that you have heard it.",
  doing: "When something is hard, keep what you say back to a few words, and go on.",
};

/** How Camic talks. Null means they haven't chosen, and the first of the two is used. */
export const Preferences = z.object({
  tone: z.enum(["gentle", "direct"]).nullable(),
  startsWith: z.enum(["listening", "doing"]).nullable(),
  questions: z.enum(["few", "more"]).nullable().describe("more: moments are talked through in ten steps instead of three"),
});
export type Preferences = z.infer<typeof Preferences>;

export const TOO_MANY = "Too many questions";
export const TOO_VAGUE = "Too vague";

/** What the AI is told about how to write. Never what to ask: the script decides that, and safety is the same for all. */
export const styleFrom = ({ tone, startsWith }: Preferences, latestFit: string | undefined): string[] => [
  STYLE[tone ?? "gentle"],
  STYLE[startsWith ?? "listening"],
  ...(latestFit === TOO_VAGUE ? ["The last chat felt vague to them, so be concrete."] : []),
];
