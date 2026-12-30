"use client";

import { startTransition, useActionState } from "react";
import { save } from "./actions.ts";

export function Edit({ name, rules, model, models, from }: { name: string; rules: string; model: string; models: readonly string[]; from: string }) {
  const [error, action, pending] = useActionState(save, "");
  return (
    <form
      className="edit"
      // Not "action", which empties the form when it's done, and the text would be gone if it couldn't be saved.
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => action(form));
      }}
    >
      <input type="hidden" name="name" value={name} />
      <label htmlFor="rules">Text</label>
      <p className="note">Starts from {from}. Saving makes a new version, and nothing changes for parents until you use it.</p>
      <textarea id="rules" name="rules" rows={22} defaultValue={rules} required minLength={50} maxLength={10_000} />
      <label htmlFor="model">Model</label>
      <select id="model" name="model" defaultValue={model}>
        {models.map((known) => (
          <option key={known}>{known}</option>
        ))}
      </select>
      <label htmlFor="note">What did you change?</label>
      <input id="note" name="note" required maxLength={200} autoComplete="off" />
      <button disabled={pending}>Save as a new version</button>
      <p role="alert">{error}</p>
    </form>
  );
}
