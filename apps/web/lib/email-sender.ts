/**
 * Builds the "from" sender string for emails using environment variables.
 * Supports format: "Sender Name <email@example.com>"
 */
export function getEmailSender(): string {
  const name = process.env.EMAIL_FROM_NAME;
  const address = process.env.EMAIL_FROM_ADDRESS ?? "onboarding@resend.dev";

  if (name) {
    return `${name} <${address}>`;
  }

  return address;
}
