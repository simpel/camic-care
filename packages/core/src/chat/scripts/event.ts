import { type Answers, type Script, say } from "../script.ts";

export const NONE = "None of these";

const STRONG = ["It's fading", "Quite strong", "Very strong"];

/** The angle the parent landed on: the one they picked, or their own when none of ours fitted. */
const reading = ({ angle, reason }: Answers) => (angle === NONE ? reason : angle);

/** Looks at one moment that has just been told. */
export const event: Script = {
  version: "event-2",
  steps: ["What happened", "Another angle", "One small step"],
  background: ({ whatHappened }) => whatHappened ?? "",
  soFar: (answers) => [
    { label: "First it felt like", text: answers.feeling },
    { label: "It could also be", text: reading(answers) },
    { label: "Your step this week", text: answers.step },
  ],
  questions: {
    before: {
      step: 0,
      source: "separate",
      task:
        "In one line, say back what happened, using only what the parent told you, and that this chat looks at just that moment. Then ask what happened right before it. Give no choices.",
      fixed: () => say(["In this chat we look at just that moment.", "What happened right before it?"]),
    },
    feeling: {
      step: 0,
      source: "notice",
      task:
        "In one line, say back what happened as plain events, without judging anyone. Then ask what it felt like for the parent. Give 2 or 3 short choices in the parent's voice that fit what they told you.",
      fixed: () => say(["Thanks. Let's stay with you for a second.", "What did that feel like?"], ["Like I'd done something wrong", "Like I don't matter", "Mostly worried"]),
    },
    strength: {
      step: 0,
      source: "notice",
      task: null,
      fixed: () => say(["That's a hard thing to be met with.", "How strong is that feeling right now?"], ["Very strong", "Quite strong", "It's fading"]),
    },
    angle: {
      step: 1,
      source: "need",
      task:
        "Say that only the teen knows, but that there is often something underneath a moment like this. Ask if any of the possibilities ring true. The choices are exactly 3 different possible needs or reasons behind what the teen did, each a short sentence that fits what the parent told you. None of them may blame the teen or the parent.",
      fixed: () =>
        say(
          ["There is often something underneath a moment like this. Only your teen knows what, but here are three possibilities.", "Does any of them ring true?"],
          ["Something else that day had hurt or worried them", "They were checking that I'd stay, even at their worst", "They were worn out, and one more thing was too much"],
        ),
      always: [NONE],
    },
    reason: {
      step: 1,
      source: "separate",
      task: null,
      fixed: ({ angle }) =>
        angle === NONE ? say(["That's fine, you know them best.", "What do you think it could be?"]) : say(["What makes you think it could be that?"], ["Something I noticed", "It's just a feeling"]),
    },
    need: {
      step: 1,
      source: "need",
      task:
        "In one line, say that this is worth holding on to, even though you can't know. Then ask what the teen may have needed from the parent right then, if that was it. Give 2 short choices in the parent's voice.",
      fixed: () => say(["Worth holding on to, even if we don't know yet.", "If that's what was going on, what do you think they needed from you right then?"], ["To know I'm still here", "Some space"]),
      always: ["I don't know"],
    },
    step: {
      step: 2,
      source: "support",
      task:
        "Say that the parent can show this without having to talk about it, and ask which they could do this week. The choices are exactly 3 small, concrete, kind things to do that fit the need. They are things to do, never lines to say, never a rule, a reward or a consequence, and never about the teen changing.",
      fixed: () =>
        say(
          ["You can show that without having to talk about it.", "Which of these could you do this week?"],
          ["Sit in the same room for ten minutes, without bringing it up", "Knock, leave something warm to drink, and go", "Do something ordinary together, and let it be quiet"],
        ),
      // The step is the point of the chat, so the moment is saved then, even if they leave before the last questions.
      async save(tx, { id, profileId, title, whatHappened, happenedOn, teens }, answers) {
        if (whatHappened === null || happenedOn === null) throw new Error("A chat about a moment had no moment.");
        const { feeling: firstFeeling, step } = answers;
        const strength = STRONG.indexOf(answers.strength ?? "");
        await tx.moment.create({
          data: { profileId, title, whatHappened, happenedOn, firstFeeling, otherAngle: reading(answers), step, strength: strength < 0 ? null : strength, teens: { connect: teens.map((t) => ({ id: t.id })) }, chats: { connect: { id } } },
        });
      },
    },
    now: {
      step: 2,
      source: null,
      task: null,
      showsSoFar: true,
      fixed: () => say(["Here is where you got to.", "How does it feel now, compared to when we started?"], ["A bit lighter", "The same", "Heavier"]),
    },
    fit: {
      step: 2,
      source: null,
      task: null,
      fixed: ({ now }) =>
        say(
          [
            now === "Heavier" ? "Thanks for telling me. Some moments stay heavy, and Get help is there if you want to talk to a person." : "Thanks for telling me.",
            "One last thing. How was this chat for you?",
          ],
          ["Right for me", "Too many questions", "Too vague", "It didn't fit us"],
        ),
    },
    end: {
      step: 2,
      source: null,
      task: null,
      fixed: () => say(["Thanks. It's saved, with the step you picked."]),
    },
  },
};
