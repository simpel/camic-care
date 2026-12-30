import { z } from "zod";

export const Source = z.object({
  id: z.enum(["notice", "separate", "need", "support", "goal", "wait", "calm", "listen", "ask"]),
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

/** General advice, and never more than that: it says so in "testedOn". */
const general = { version: "2026-12-30", testedOn: "General advice to parents, not one method that was tested", reviewedByClinician: false } as const;
const COPING = "https://www.nhs.uk/mental-health/children-and-young-adults/advice-for-parents/cope-with-your-teenager/";

/** Where each question and piece of advice comes from, shown behind "Why I'm asking this". Nothing is asked or advised without one. */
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
  goal: {
    id: "goal",
    version: "2026-12-30",
    method: "Rate how close you are to your own goal",
    comesFrom: "Goal Based Outcomes, used in youth mental health care in the UK",
    testedOn: "Young people, parents and professionals in youth services. It is a way to follow a goal, not a method that helps in itself",
    whatCamicChanged: "You rate it on your own, not together with a professional",
    reviewedByClinician: false,
    url: "https://www.corc.uk.net/outcome-experience-measures/goal-based-outcomes/",
  },
  wait: {
    ...general,
    id: "wait",
    method: "Don't force the conversation",
    comesFrom: "UNICEF, tips for communicating with your teen",
    whatCamicChanged: "Camic suggests it because you said that giving it time helped",
    url: "https://www.unicef.org/georgia/stories/11-tips-communicating-your-teen",
  },
  calm: {
    ...general,
    id: "calm",
    method: "Be a calm, steady presence, and step back when you need to",
    comesFrom: "The NHS, advice on coping with your teenager",
    whatCamicChanged: "Camic suggests it because you said that your own calm helped",
    url: COPING,
  },
  listen: {
    ...general,
    id: "listen",
    method: "Listen when they want to talk, and let them finish",
    comesFrom: "The NHS, advice on coping with your teenager",
    whatCamicChanged: "Camic suggests it because you said that saying less helped",
    url: COPING,
  },
  ask: {
    ...general,
    id: "ask",
    method: "Help them think for themselves",
    comesFrom: "The NHS, advice on talking to your teenager",
    whatCamicChanged: "Camic suggests it because you said that it helped when they had a say",
    url: "https://www.nhs.uk/mental-health/children-and-young-adults/advice-for-parents/talk-to-your-teenager/",
  },
} as const satisfies Record<string, Source>;
