"use client";

import { useActionState } from "react";
import { start } from "./actions.ts";

export function Start({ set, title }: { set: string; title: string }) {
  const [error, action, pending] = useActionState(start, "");
  return (
    <form action={action} className="bar">
      <input type="hidden" name="set" value={set} />
      <button disabled={pending} aria-label={`Run "${title}"`}>
        Run
      </button>
      <p role="alert">{error}</p>
    </form>
  );
}
