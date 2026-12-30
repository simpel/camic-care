"use client";

import { useActionState } from "react";
import { type SignIn, signIn, signInLocally } from "./actions.ts";

export function LocalSignIn() {
  const [state, action, pending] = useActionState<SignIn>(signInLocally, { email: "", codeSent: false });
  return (
    <form action={action} className="narrow">
      <button className="link" disabled={pending}>
        Sign in as admin@example.com (development)
      </button>
      <p role="alert">{state.error}</p>
    </form>
  );
}

export function SignInForm() {
  const [state, action, pending] = useActionState<SignIn, FormData>(signIn, { email: "", codeSent: false });
  return (
    <form action={action} className="narrow">
      {state.codeSent ? (
        <>
          <p>We sent a code to {state.email}.</p>
          <label htmlFor="code">The 6 digits</label>
          <input key="code" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required autoFocus />
          <button disabled={pending}>Sign in</button>
          <button className="link" name="restart" formNoValidate disabled={pending}>
            Send a new code
          </button>
        </>
      ) : (
        <>
          <label htmlFor="email">Email</label>
          <input key="email" id="email" name="email" type="email" autoComplete="email" defaultValue={state.email} required autoFocus />
          <button disabled={pending}>Email me a code</button>
        </>
      )}
      <p role="alert">{state.error}</p>
    </form>
  );
}
