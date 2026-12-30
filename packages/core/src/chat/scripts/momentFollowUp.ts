import { type Answers, type Script, say } from "../script.ts";

const CALMER = "It's been calmer";
const HARDER = "It's been harder";

const leadFrom = ({ since }: Answers) => (since === CALMER ? "helped" : since === HARDER ? "hardest" : "noticed");

const LABELS = { helped: "What helped", noticed: "What you noticed", hardest: "The hardest part" };

/** Asks how things have been, some days after a moment was talked through. */
export const momentFollowUp: Script = {
  version: "moment-follow-up-2",
  steps: ["Since we talked"],
  background: ({ moment }) => (moment ? [moment.whatHappened, moment.step].filter(Boolean).join("\n") : ""),
  soFar: (answers) => [
    { label: "Since we talked", text: answers.since },
    { label: LABELS[leadFrom(answers)], text: answers.note },
  ],
  questions: {
    since: {
      step: 0,
      source: null,
      task: null,
      fixed: () => say(["We talked about this a while ago.", "How have things been since?"], [CALMER, "About the same", HARDER]),
    },
    note: {
      step: 0,
      source: null,
      task: null,
      fixed: (answers) =>
        ({
          helped: say(["What do you think helped?"], ["My small step", "We gave it a few days", "We agreed on it together"]),
          noticed: say(["That's worth knowing too.", "What have you noticed?"], ["We haven't talked about it", "It keeps coming up", "I'm not sure"]),
          hardest: say(["I'm sorry it's been harder.", "What has been the hardest part?"], ["They won't talk to me", "We keep arguing about it", "I don't know what to do next"]),
        })[leadFrom(answers)],
      async save(tx, { profileId, momentId }, answers) {
        await tx.followUp.create({ data: { profileId, momentId, happened: answers.since ?? "", lead: leadFrom(answers), note: answers.note ?? "" } });
      },
    },
    end: { step: 0, source: null, task: null, showsSoFar: true, fixed: () => say(["Thank you. It's saved with the moment."]) },
  },
};
