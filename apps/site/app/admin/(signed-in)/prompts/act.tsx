"use client";

import { type ReactNode, useActionState } from "react";

type Props = { action: (before: string, form: FormData) => Promise<string>; name: string; versionId: string; about: string; children: ReactNode };

/** One button that does one thing to one version. */
export function Act({ action, name, versionId, about, children }: Props) {
  const [error, act, pending] = useActionState(action, "");
  return (
    <form action={act}>
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="versionId" value={versionId} />
      <button className="link" disabled={pending}>
        {children} <span className="hidden">{about}</span>
      </button>
      <span role="alert">{error}</span>
    </form>
  );
}
