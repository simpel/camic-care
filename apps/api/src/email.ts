import { Resend } from "resend";

type Email = { to: string; subject: string; text: string };

/** Plain text on purpose: it looks like a note from a person and reads well everywhere. */
async function send(...emails: Email[]) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set.");
    for (const { to, subject, text } of emails) console.log(`\n[email] to ${to}\n${subject}\n\n${text}\n`);
    return;
  }
  const from = process.env.EMAIL_FROM || "Camic Care <notifications@mail.camic.app>";
  // One request, so either all of them are accepted or none.
  const { error } = await new Resend(key).batch.send(emails.map((email) => ({ from, ...email })));
  if (error) throw new Error(`Resend refused an email: ${error.name}`);
}

export const sendSignInCode = (to: string, code: string) =>
  send({
    to,
    subject: `${code} is your Camic Care code`,
    text: `Your code is ${code}. It works for 10 minutes.\n\nIf you didn't try to sign in, you can ignore this email.`,
  });

export const sendWaitlistWelcome = (to: string) =>
  send({
    to,
    subject: "You're on the Camic Care waiting list",
    text: "Thanks for signing up. We'll email you again when Camic Care is ready for you to try.\n\nIf you didn't sign up, or want to be taken off the list, just write to joel@camic.app.",
  });

/** The email that lets someone in from the waiting list. Null until there is an address to send them to. */
export function inviteEmail(): Omit<Email, "to"> | null {
  const url = process.env.INVITE_URL;
  if (!url) return null;
  return {
    subject: "Camic Care is ready for you to try",
    text: `You joined the waiting list for Camic Care, our iPhone app for parents of teenagers. You can try it now:\n\n${url}\n\nQuestions, or something that doesn't work? Just write to joel@camic.app.`,
  };
}

export async function sendInvites(to: string[]) {
  const email = inviteEmail();
  if (!email) throw new Error("INVITE_URL is not set.");
  await send(...to.map((address) => ({ to: address, ...email })));
}

export const sendDangerCheckAlarm = (to: string[], failed: number, calls: number) =>
  send(
    ...to.map((address) => ({
      to: address,
      subject: "Camic Care: the AI's check for danger is failing",
      text: `In the last hour, ${failed} of ${calls} checks got no answer. The phrase list still runs, and those chats go on with fixed texts and the way to help in sight.\n\nSee the numbers under AI in the admin, and OpenAI's status at https://status.openai.com.`,
    })),
  );
