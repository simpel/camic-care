import { type Answers, type Script, say } from "../script.ts";
import { SCALE, closeness } from "./newGoal.ts";

const SAME = "No real difference";
const FINISHED = "It's finished for now";

const leadFrom = ({ happened }: Answers) => (happened === SAME ? "noticed" : "helped");

/** Talks through a goal the parent has just ticked off. */
export const goalFollowUp: Script = {
  version: "goal-follow-up-2",
  steps: ["How it went"],
  background: ({ goal }) => goal?.title ?? "",
  soFar: (answers) => [
    { label: "What happened", text: answers.happened },
    { label: leadFrom(answers) === "helped" ? "What helped" : "What you noticed", text: answers.note },
  ],
  questions: {
    happened: {
      step: 0,
      source: null,
      task: null,
      fixed: () => say(["You did what you set out to do.", "What happened?"], ["It was calmer than usual", "They came to me", SAME]),
    },
    note: {
      step: 0,
      source: null,
      task: null,
      fixed: (answers) =>
        leadFrom(answers) === "helped"
          ? say(["What do you think helped?"], ["I took my time", "I kept it short", "I was less stressed myself"])
          : say(["That's worth knowing too.", "What was it like for you?"], ["Hard to hold back", "Fine, just quiet", "I'm not sure"]),
      async save(tx, { profileId, goalId }, answers) {
        await tx.followUp.create({ data: { profileId, goalId, happened: answers.happened ?? "", lead: leadFrom(answers), note: answers.note ?? "" } });
      },
    },
    close: {
      step: 0,
      source: "goal",
      task: null,
      isScale: true,
      fixed: () => say(["How close are you to your goal now? 0 is not at all, and 10 is all the way there."], SCALE),
      async save(tx, { goalId, profileId }, { close }) {
        const value = closeness(close);
        if (value !== null && (await tx.goal.count({ where: { id: goalId ?? "", profileId } }))) await tx.goalRating.create({ data: { goalId: goalId ?? "", value } });
      },
    },
    keep: {
      step: 0,
      source: null,
      task: null,
      fixed: () => say(["Do you want to keep this goal going, or is it finished for now?"], ["Keep it going", FINISHED]),
      async save(tx, { goalId, profileId }, { keep }) {
        await tx.goal.updateMany({ where: { id: goalId ?? "", profileId }, data: keep === FINISHED ? { closedAt: new Date() } : { doneAt: null } });
      },
    },
    end: {
      step: 0,
      source: null,
      task: null,
      showsSoFar: true,
      fixed: ({ keep }) => say([keep === FINISHED ? "Then it's finished for now. What you told me is saved with it." : "Then it stays on your list. What you told me is saved with it."]),
    },
  },
};
