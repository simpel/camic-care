import { type Question, say } from "../script.ts";

export const SEVERAL = "More than one";

/** Whose moment or goal it is, for a parent with more than one teen. */
export const who: Question = {
  step: 0,
  source: null,
  task: null,
  skip: (_answers, { teens }) => teens.length < 2,
  fixed: (_answers, { teens }) => say(["Who is this about?"], [...teens.map((t) => t.nickname), SEVERAL]),
  async save(tx, { id, profileId }, answers) {
    const teen = await tx.teen.findFirst({ where: { profileId, nickname: answers.who }, select: { id: true } });
    if (teen) await tx.chat.update({ where: { id }, data: { teens: { connect: teen } } });
  },
};
