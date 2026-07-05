import { Resend } from 'resend'

const FROM = 'me@joelsanden.se'

function emailLayout(content: string, footer: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#f8f8f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f8f8;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:40px 40px 32px;">
              <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#aaa;">Therapy</p>
              ${content}
            </td>
          </tr>
          <tr>
            <td style="padding:24px 40px 32px;border-top:1px solid #f0f0f0;">
              <p style="margin:0;font-size:12px;color:#aaa;line-height:1.6;">${footer}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function createEmailSender(apiKey: string) {
  const resend = new Resend(apiKey)

  return {
    sendVerificationEmail: async (to: string, url: string) => {
      await resend.emails.send({
        from: FROM,
        to,
        subject: 'Verify your email',
        html: emailLayout(
          `<h1 style="margin:0 0 16px;font-size:22px;font-weight:600;color:#111;">Verify your email</h1>
           <p style="margin:0 0 32px;font-size:15px;color:#555;line-height:1.6;">Click the button below to verify your email address.</p>
           <a href="${url}" style="display:inline-block;background:#111;color:#fff;font-size:14px;font-weight:500;text-decoration:none;padding:12px 28px;border-radius:6px;">Verify email</a>`,
          `If you did not create an account, you can safely ignore this email.<br />
           Having trouble? <a href="${url}" style="color:#555;word-break:break-all;">${url}</a>`,
        ),
      })
    },

    sendMagicLink: async (to: string, url: string) => {
      await resend.emails.send({
        from: FROM,
        to,
        subject: 'Your sign-in link',
        html: emailLayout(
          `<h1 style="margin:0 0 16px;font-size:22px;font-weight:600;color:#111;">Sign in to your account</h1>
           <p style="margin:0 0 32px;font-size:15px;color:#555;line-height:1.6;">Click the button below to sign in. This link expires in 1 hour and can only be used once.</p>
           <a href="${url}" style="display:inline-block;background:#111;color:#fff;font-size:14px;font-weight:500;text-decoration:none;padding:12px 28px;border-radius:6px;">Sign in</a>`,
          `If you did not request this link, you can safely ignore this email.<br />
           Having trouble? <a href="${url}" style="color:#555;word-break:break-all;">${url}</a>`,
        ),
      })
    },
  }
}
