import { z } from "zod";

export const Source = z.object({
  id: z.enum(["notice", "separate", "need", "support"]),
  version: z.string(),
  method: z.string(),
  comesFrom: z.string(),
  testedOn: z.string(),
  whatCamicChanged: z.string(),
  reviewedByClinician: z.boolean(),
  url: z.url(),
});
export type Source = z.infer<typeof Source>;

const version = "2026-12-29";

/** Where each question comes from, shown behind "Why I'm asking this". A step without one can't ask anything. */
export const SOURCES = {
  notice: {
    id: "notice",
    version,
    method: "Notice and name the feeling first",
    comesFrom: "Tuning in to Teens, a programme for parents of teens",
    testedOn: "Several trials with parents of teens, in groups with a leader",
    whatCamicChanged: "You do it in a chat, without a leader",
    reviewedByClinician: false,
    url: "https://www.cebc4cw.org/program/tuning-in-to-teens/",
  },
  separate: {
    id: "separate",
    version,
    method: "Separate what happened from what you made of it",
    comesFrom: "Cognitive behavioural methods (Beck)",
    testedOn: "Adults who had help from a professional. Not yet tested for parents using it on their own",
    whatCamicChanged: "It is used on one moment with your teen, not as treatment",
    reviewedByClinician: false,
    url: "https://www.nice.org.uk/guidance/NG134/chapter/recommendations",
  },
  need: {
    id: "need",
    version,
    method: "Look for the need behind a behaviour",
    comesFrom: "Connect, a programme for parents of teens",
    testedOn: "24 parents in an online study. No comparison group, so the evidence is early",
    whatCamicChanged: "AI suggests the possibilities. Connect has a trained leader",
    reviewedByClinician: false,
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9965466/",
  },
  support: {
    id: "support",
    version,
    method: "Show support through what you do",
    comesFrom: "SPACE, a programme for parents of anxious children",
    testedOn: "124 children aged 7 to 14, led by professionals",
    whatCamicChanged: "Only the supportive part is used here",
    reviewedByClinician: false,
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6732048",
  },
} as const satisfies Record<string, Source>;
