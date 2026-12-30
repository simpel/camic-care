import type { Learned } from "../learned.ts";
import type { Pattern } from "../patterns.ts";
import { isDark } from "./drawn.ts";
import { pictureUrl } from "./index.ts";

type Step = { step: string | null; scene: string | null; teens: { nickname: string }[] };
type Focus = {
  localTime?: string;
  /** The step we ask about now, and the one they are still trying. */
  due?: Step;
  trying?: Step;
  patterns: Pick<Pattern, "key" | "answer" | "teenIds">[];
  learned: Pick<Learned, "advice" | "teenIds">[];
  hasQuestion: boolean;
  isNew: boolean;
};

const LISTED = new Intl.ListFormat("en", { type: "conjunction" });
const withTeens = ({ teens }: Step) => (teens.length ? ` with ${LISTED.format(teens.map((t) => t.nickname))}` : "");

/** A pattern the parent has recognised, at the time of day when it often starts. */
function startingNow({ localTime, patterns }: Focus) {
  if (!localTime) return null;
  const hour = Number(localTime.slice(11, 13));
  const isWeekday = ![0, 6].includes(new Date(`${localTime.slice(0, 10)}T00:00Z`).getUTCDay());
  const recognised = (name: string) => patterns.find((p) => p.answer === "yes" && p.key.startsWith(`${name}:`));
  const afterSchool = isWeekday && hour >= 14 && hour < 17 && recognised("after_school");
  if (afterSchool) return { pattern: afterSchool, title: "Right after school is when it often starts", scene: "hall" };
  const evening = hour >= 20 && recognised("evening");
  if (evening) return { pattern: evening, title: "Late evening is when it often happens", scene: "night-kitchen" };
  return null;
}

/** What goes at the top of Home. It gives no advice of its own: only what the parent chose, or has said helps. */
export function headerFor(focus: Focus) {
  const { due, trying, learned, hasQuestion, isNew } = focus;
  const show = (title: string, text: string, scene: string) => ({ title, text, picture: pictureUrl("scene", scene), isDark: isDark(scene) });

  if (due) return show(`You planned a small step${withTeens(due)}`, "It's been a few days, so I'm asking.", due.scene ?? "living-room");
  const now = startingNow(focus);
  if (now) {
    const helped = learned.find((l) => now.pattern.teenIds.every((id) => l.teenIds.includes(id)));
    return show(now.title, helped?.advice ?? "You've told me that you recognise this.", now.scene);
  }
  if (trying?.step) return show(`Your small step${withTeens(trying)}`, trying.step, trying.scene ?? "living-room");
  if (isNew) return show("Think of one moment that stayed with you", "We look at it together. It takes about five minutes.", "kitchen");
  if (hasQuestion) return show("There's one thing waiting for you", "Whenever you have a few minutes.", "chair");
  return show("Nothing to try right now", "I'm here when something comes up.", "kitchen");
}
