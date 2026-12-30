import { dangerCheckHealth } from "@camic/core";
import { admins } from "./admin.ts";
import { sendDangerCheckAlarm } from "./email.ts";

const EVERY = 10 * 60 * 1000;
const QUIET = 12 * 60 * 60 * 1000;

let lastAlarm = 0;

/** Emails the admins when the AI's look for danger keeps failing, at most twice a day. */
export async function checkDangerCheck(): Promise<void> {
  if (Date.now() - lastAlarm < QUIET || !admins().length) return;
  const { calls, failed, isBad } = await dangerCheckHealth();
  if (!isBad) return;
  await sendDangerCheckAlarm(admins(), failed, calls);
  lastAlarm = Date.now();
}

export function watchDangerCheck() {
  setInterval(() => void checkDangerCheck().catch((error: Error) => console.error("danger check alarm:", error.name)), EVERY).unref();
}
