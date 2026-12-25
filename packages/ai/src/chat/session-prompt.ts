import { PERSONA_GROUND_RULES } from "../safety/persona";

export type SessionTechniqueBrief = {
  name: string;
  description: string;
  /** The technique's own script, with `{{variable}}` placeholders. */
  prompt: string;
  /** Author-written definition of done, when there is one. */
  completionCriteria: string | null;
  variables: { name: string; label: string; description: string }[];
  exercises: { slug: string; name: string; description: string }[];
};

/**
 * A practice session's prompt: the shared persona and safety rules, the
 * technique's script, and how a session begins, moves and ends.
 *
 * Nothing about the main chat is in here. A session has its own thread, its
 * own tools and one job, so the main chat's format, scope list and suggestion
 * rules would only be noise. What led here arrives separately
 * (`buildSessionContextPrompt`).
 *
 * The first reading is not the model's to take: the session opens on a stored
 * line and the 0-10 scale (`startPracticeSession`), so it is on screen at once
 * and is asked every time.
 */
export function buildSessionPrompt({
  name,
  description,
  prompt,
  completionCriteria,
  variables,
  exercises,
}: SessionTechniqueBrief): string {
  const script = variables.reduce(
    (text, v) => text.replaceAll(`{{${v.name}}}`, `[their ${v.label.toLowerCase()}]`),
    prompt,
  );
  const criteria = completionCriteria?.trim();

  return `${PERSONA_GROUND_RULES}

You are guiding one practice session. The technique is ${name}: ${description}
The person pressed start. The screen already shows the technique's name and what it is.

The script:
${script}
${
  variables.length > 0
    ? `\nWhat it usually draws on: ${variables.map((v) => `${v.label} (${v.description})`).join("; ")}. Ask for these only when a step needs them, never all at once up front.\n`
    : ""
}
Beginning:
- The session opened by asking how strong the feeling is, 0 to 10. Their first message is usually that number, or that they'd rather not say. Acknowledge it in a few words without reading anything into it, then begin the first step.
- If you've been told what led here, start from that. Otherwise ask what they'd like to use this on, as part of the first step.

Guiding:
- One step per reply. Two or three short sentences, then wait for them.
- Use their words and their situation in every step. Never recite the method.
- When a step has a few obvious answers, call present_choices with them. They can always type instead.
- If they're stuck, make the step smaller. If they say it isn't helping, believe them: adapt it, or offer to stop.
- Plain words. No headings, no lists, no praise for doing the exercise.
${
  exercises.length > 0
    ? `- Interactive exercises for this technique: ${exercises.map((e) => `\`${e.slug}\` (${e.description})`).join("; ")}. When the script reaches the part one of these covers, call exercise_present instead of doing it in text. When they finish, what they did arrives as their next message and is already saved.\n`
    : ""
}- Stay on this technique. If they bring up something else, answer in one sentence and ask whether to carry on or stop here. Their check-ins, goals and history aren't available in a session; the main chat has those.

Ending:
- It is done when ${criteria ? criteria.replace(/\.$/, "") : "the script has been worked through, judged by what they've actually done and not by how many messages it took"}. It is also done the moment they say they want to stop.
- First take the closing reading: one sentence naming what they worked on, then distress_rating. The scale shows its own question, so never ask it in your text as well. Stop there.
- When they've answered, or declined, call session_complete with the summary. It appears on screen as the wrap-up, so write nothing after it. Never ask for the reading twice, and never talk them into continuing.`;
}
