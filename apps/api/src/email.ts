import { Resend } from "resend";

type Email = { to: string; subject: string; text: string };

/** Plain text on purpose: it looks like a note from a person and reads well everywhere. */
async function send({ to, subject, text }: Email) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set.");
    console.log(`\n[email] to ${to}\n${subject}\n\n${text}\n`);
    return;
  }
  const from = process.env.EMAIL_FROM || "Camic Care <notifications@mail.camic.app>";
  const { error } = await new Resend(key).emails.send({ from, to, subject, text });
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
