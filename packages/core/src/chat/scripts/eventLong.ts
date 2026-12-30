import { type Answers, type Script, say } from "../script.ts";
import { NONE, event, fit, saveMoment, strength } from "./event.ts";

const reading = ({ angle, rethink }: Answers) => (angle === NONE ? rethink : angle);

const { before, feeling, angle, step, now } = event.questions as Record<"before" | "feeling" | "angle" | "step" | "now", (typeof event.questions)[string]>;

/** The same as event, for a parent who wants to take their time: it also looks at the thought in their head. */
export const eventLong: Script = {
  version: "event-long-1",
  steps: [
    "What happened",
    "What you felt",
    "The thought in your head",
    "What makes it feel true",
    "What doesn't fit",
    "What they may have needed",
    "Another angle",
    "How it feels now",
    "One small step",
    "When you'll do it",
  ],
  background: event.background,
  soFar: (answers) => [
    { label: "First it felt like", text: answers.feeling },
    { label: "It could also be", text: reading(answers) },
    { label: "Your step", text: answers.step },
    { label: "When", text: answers.when },
  ],
  questions: {
    before: { ...before, step: 0 },
    feeling: { ...feeling, step: 1 },
    strength: { ...strength, step: 1 },
    thought: {
      step: 2,
      source: "separate",
      task: "In a few words, show that you have heard the feeling. Then ask what went through the parent's mind right then. Give no choices.",
      fixed: () => say(["Behind a strong feeling there is often a thought.", "What went through your mind right then?"]),
    },
    true: {
      step: 3,
      source: "separate",
      task: "Say that the thought would hurt anyone, without saying that it is true. Then ask what makes it feel true. Give no choices.",
      fixed: () => say(["That thought would hurt anyone.", "What makes it feel true?"]),
    },
    against: {
      step: 4,
      source: "separate",
      task: null,
      fixed: () => say(["Now look for the other side of it.", "Is there anything, from this week or before, that doesn't fit with that thought?"], ["I can't think of anything"]),
    },
    angle: { ...angle, step: 5 },
    rethink: {
      step: 6,
      source: "separate",
      task: "Ask how the parent would put what happened now, with what they found in mind. Give no choices, and don't suggest an answer.",
      fixed: () => say(["Keep that in mind for a second.", "How would you put what happened now, in one sentence?"]),
    },
    now: { ...now, step: 7, showsSoFar: undefined, fixed: () => say(["Thanks. That isn't easy to do.", "How does it feel now, compared to when we started?"], ["A bit lighter", "The same", "Heavier"]) },
    step: { ...step, step: 8, save: (tx, about, answers) => saveMoment(tx, about, answers, reading(answers)) },
    when: { step: 9, source: "support", task: null, fixed: () => say(["A time makes it easier to do.", "When would be a good moment?"], ["Tomorrow", "One evening this week", "At the weekend"]) },
    fit: { ...fit, step: 9, showsSoFar: true },
    end: { step: 9, source: null, task: null, fixed: () => say(["Thanks. It's saved, with the step you picked."]) },
  },
};
