import { type Script, say } from "../script.ts";

const HARD = "No, it still feels hard";
const PARTLY = "It's better in some ways, not others";
const NOTHING_YET = "Nothing yet";
const NEW = "Choose new ones";

/** Every four weeks: does what Camic has noticed match how it feels, and are the goals still the right ones. */
export const lookBack: Script = {
  version: "look-back-1",
  steps: ["Looking back"],
  background: () => "",
  soFar: ({ match, helped }) => [
    { label: "How it feels at home", text: match },
    { label: "What has helped most", text: helped },
  ],
  leadsTo: "goals",
  questions: {
    match: {
      step: 0,
      source: null,
      task: null,
      fixed: (_answers, { patterns }) =>
        patterns.length
          ? say(["This is what I've seen in what you've told me.", ...patterns, "Does that match how it feels at home?"], ["Yes, mostly", PARTLY, HARD])
          : say(["Let's look back at the last few weeks.", "Does it feel any easier at home?"], ["Yes, mostly", PARTLY, HARD]),
    },
    helped: {
      step: 0,
      source: null,
      task: null,
      fixed: ({ match }) =>
        say(
          [match === HARD ? "Thanks for being honest." : match === PARTLY ? "That's common, and good to know." : "That's good to hear.", match === HARD ? "What has helped, even a little?" : "What has helped you most?"],
          ["Waiting before I ask", "Seeing it from their side", "Having somewhere to think", NOTHING_YET],
        ),
    },
    goals: {
      step: 0,
      source: null,
      task: null,
      skip: (_answers, { hasGoals }) => !hasGoals,
      fixed: ({ helped }) =>
        say(
          [
            helped === NOTHING_YET ? "Then something should change. If it stays this hard, a professional can do things I can't, and Get help shows where to start." : "Thanks. That's worth doing more of.",
            "Do you want to keep your goals, or choose new ones?",
          ],
          ["Keep them", NEW],
        ),
    },
    end: {
      step: 0,
      source: null,
      task: null,
      showsSoFar: true,
      fixed: ({ goals, helped }) =>
        say([
          ...(goals === undefined && helped === NOTHING_YET ? ["If it stays this hard, a professional can do things I can't. Get help shows where to start."] : []),
          goals === NEW ? "Okay. Under Goals you can tick off the old ones and add new ones." : "Thank you. We'll look back again in four weeks.",
        ]),
    },
  },
};
