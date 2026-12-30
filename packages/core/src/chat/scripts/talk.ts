import { type Script, firstWords, say } from "../script.ts";
import { who } from "./who.ts";

const UNSURE = "I'm not sure where to start";

/** The open start: hears what is on their mind, and picks out one moment to give a chat of its own. */
export const talk: Script = {
  version: "talk-1",
  steps: ["What's on your mind"],
  background: () => "",
  soFar: () => [],
  questions: {
    why: {
      step: 0,
      source: null,
      task: null,
      skip: (_answers, { isFirst, mentioned }) => !isFirst || mentioned !== undefined,
      fixed: (_answers, { hope }) =>
        say(
          [hope ? `Hi, I'm Camic. You said you'd like ${hope}, so let's start there.` : "Hi, I'm Camic. We take it one small thing at a time.", "What made you open Camic today?"],
          ["Something that happened", "Something that keeps happening", UNSURE],
        ),
    },
    who,
    tell: {
      step: 0,
      source: null,
      task: null,
      fixed: ({ why }, { mentioned }) =>
        say([
          ...(mentioned ? [`You mentioned this before: ${mentioned}.`] : why === UNSURE ? ["That's okay. Start anywhere, with one time that stayed with you."] : []),
          "What happened? Tell it the way it comes, and leave out names.",
        ]),
      async save(tx, { id, profileId, title }, { tell = "" }) {
        // The chat is named after what they mentioned, when it came from that.
        await tx.later.deleteMany({ where: { profileId, title, whatHappened: null } });
        const { teens } = await tx.chat.findUniqueOrThrow({ where: { id }, select: { teens: { select: { id: true } } } });
        await tx.later.create({ data: { profileId, chatId: id, title: firstWords(tell), whatHappened: tell, teens: { connect: teens } } });
      },
    },
    end: {
      step: 0,
      source: null,
      task: null,
      fixed: () => say(["Thanks for telling me. It sounds like this one stayed with you.", "Let's give it a chat of its own, so we can take it slowly."]),
    },
  },
};
