import type { Context } from "hono";
import { html, raw } from "hono/html";
import { prisma } from "@camic/db";

/** The two pages a person sees when they connect another client, such as Claude. The iPhone app doesn't use them. */
const page = (title: string, body: ReturnType<typeof html>, script: string) => html`<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${title} · Camic Care</title>
      <style>
        body { font: 17px/1.5 system-ui, sans-serif; color: #2b1c20; background: #fbf3f0; margin: 0; }
        main { max-width: 22rem; margin: 15vh auto 0; padding: 0 1.25rem; }
        h1 { font-size: 1.6rem; line-height: 1.2; }
        label { display: block; margin-bottom: 0.4rem; }
        input, button { font: inherit; width: 100%; box-sizing: border-box; padding: 0.8rem; border-radius: 0.7rem; border: 1px solid #8c6f72; margin-bottom: 0.8rem; }
        button { background: #2f5d62; border-color: #2f5d62; color: #fff; font-weight: 600; cursor: pointer; }
        button.quiet { background: none; color: #2f5d62; }
        [hidden] { display: none; }
      </style>
    </head>
    <body>
      <main>${body}<p id="message" role="alert"></p></main>
      <script>
        ${raw(script)}
      </script>
    </body>
  </html>`;

// Better Auth signs the query of these pages and wants it back, exactly as it was, with each answer.
const POST = `
  const message = document.getElementById("message");
  async function post(path, body) {
    message.textContent = "";
    const response = await fetch("/auth" + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, oauth_query: location.search.slice(1) }),
    });
    const answer = await response.json().catch(() => null);
    if (response.ok && answer?.url) location.href = answer.url;
    else if (!response.ok) message.textContent = answer?.message ?? "Something went wrong. Try again.";
    return response.ok;
  }`;

export const signInPage = (c: Context) =>
  c.html(
    page(
      "Sign in",
      html`<h1>Sign in to Camic Care</h1>
        <form id="ask">
          <label for="email">Email</label>
          <input id="email" type="email" autocomplete="email" required />
          <button>Email me a code</button>
        </form>
        <form id="enter" hidden>
          <label for="code">The 6 digits we sent you</label>
          <input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" required />
          <button>Sign in</button>
        </form>`,
      `${POST}
  const ask = document.getElementById("ask"), enter = document.getElementById("enter");
  const email = document.getElementById("email"), code = document.getElementById("code");
  ask.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (await post("/email-otp/send-verification-otp", { email: email.value, type: "sign-in" })) {
      ask.hidden = true;
      enter.hidden = false;
      code.focus();
    }
  });
  enter.addEventListener("submit", (event) => {
    event.preventDefault();
    post("/sign-in/email-otp", { email: email.value, otp: code.value });
  });`,
    ),
  );

export async function consentPage(c: Context) {
  const clientId = c.req.query("client_id") ?? "";
  const client = await prisma.oauthClient.findUnique({ where: { clientId } });
  if (!client) return c.html(page("Connect", html`<h1>That link doesn't work any more</h1><p>Start again from the app you came from.</p>`, ""), 400);
  // The name is whatever the client calls itself, so the address it sends people back to is shown as well.
  const hosts = client.redirectUris.map((uri) => URL.parse(uri)?.host ?? uri).join(", ");
  return c.html(
    page(
      "Connect",
      html`<h1>Let ${client.name ?? "this app"} use your Camic Care account?</h1>
        <p>It can read your saved moments and goals, add moments and rate your goals. What it reads is then handled by them, not by us.</p>
        <p>You'll be sent back to ${hosts}.</p>
        <button id="yes">Allow</button>
        <button id="no" class="quiet">Don't allow</button>`,
      `${POST}
  document.getElementById("yes").addEventListener("click", () => post("/oauth2/consent", { accept: true }));
  document.getElementById("no").addEventListener("click", () => post("/oauth2/consent", { accept: false }));`,
    ),
  );
}
