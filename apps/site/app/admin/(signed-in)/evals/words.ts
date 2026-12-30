export const STATES = { done: "", running: ", still running", cutOff: ", cut off before the end" };

export const time = (value: string) => new Date(value).toLocaleString("sv-SE", { timeZone: "Europe/Stockholm", dateStyle: "short", timeStyle: "short" });

export const score = ({ passed, failed, noAnswer, cases }: { passed: number; failed: number; noAnswer: number; cases: number }) =>
  [`${passed} of ${cases} passed`, failed && `${failed} failed`, noAnswer && `${noAnswer} got no answer`].filter(Boolean).join(", ");
