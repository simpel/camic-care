import { type Script, say } from "../script.ts";
import { who } from "./who.ts";

export const SCALE = Array.from({ length: 11 }, (_, i) => String(i));

export const closeness = (answer: string | undefined): number | null => (answer !== undefined && SCALE.includes(answer) ? Number(answer) : null);

/** Finds something the parent wants to do, how close they are, and the first step. */
export const newGoal: Script = {
  version: "new-goal-1",
  steps: ["Your goal"],
  background: () => "",
  soFar: ({ title, close, step }) => [
    { label: "Your goal", text: title },
    { label: "How close you are today", text: closeness(close) === null ? undefined : `${close} of 10` },
    { label: "Your first step", text: step },
  ],
  leadsTo: "goals",
  questions: {
    who,
    title: {
      step: 0,
      source: null,
      task: null,
      fixed: (_answers, { patterns }) =>
        say(
          [...(patterns[0] ? [patterns[0], "That could be worth working on."] : []), "What would you like to work towards? Pick something you can do, whatever your teen does."],
          ["Wait a while before I ask about their day", "Stay calm when it gets loud", "Do one thing together every week"],
        ),
    },
    close: { step: 0, source: "goal", task: null, isScale: true, fixed: () => say(["How close are you today? 0 is not at all, and 10 is all the way there."], SCALE) },
    step: {
      step: 0,
      source: "goal",
      task: null,
      fixed: () => say(["Okay. What would one step closer look like?"], ["I do it once this week", "I pick a time that is usually calm", "I notice when it's hard, and take a breath"]),
      async save(tx, { id, profileId }, { title = "", close, step }) {
        const { teens } = await tx.chat.findUniqueOrThrow({ where: { id }, select: { teens: { select: { id: true } } } });
        const value = closeness(close);
        await tx.goal.create({ data: { profileId, title: title.slice(0, 200), step, teens: { connect: teens }, ...(value !== null && { ratings: { create: { value } } }) } });
      },
    },
    end: { step: 0, source: null, task: null, showsSoFar: true, fixed: () => say(["Then that's your first step. Tick the goal off when you've done it, and I'll ask how it went."]) },
  },
};
