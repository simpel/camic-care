"use client";

import { useRef, useState, useTransition } from "react";
import { type Result, add, invite, remove } from "./actions.ts";

type Entry = { id: string; email: string; createdAt: string; invitedAt: string | null };
/** What is about to happen, shown in the dialog before it does. */
type Ask = { invite: Entry[]; again: boolean } | { remove: Entry };

const date = (value: string) => value.slice(0, 10);

export function WaitingList({ entries, invitation }: { entries: Entry[]; invitation: { subject: string; text: string } | null }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [ask, setAsk] = useState<Ask | null>(null);
  const [result, setResult] = useState<Result>({});
  const [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const addForm = useRef<HTMLFormElement>(null);

  const waiting = entries.filter((entry) => !entry.invitedAt);
  const chosen = waiting.filter((entry) => picked.has(entry.id));

  function open(next: Ask) {
    setAsk(next);
    dialog.current?.showModal();
  }

  const run = (action: () => Promise<Result>, after?: () => void) =>
    startTransition(async () => {
      setResult({});
      const answer = await action().catch((): Result => ({ error: "No answer from the server. Reload the page to see what happened." }));
      setResult(answer);
      if (answer.done) after?.();
    });

  function confirm() {
    dialog.current?.close();
    if (!ask) return;
    if ("remove" in ask) run(() => remove(ask.remove.id));
    else run(() => invite(ask.invite.map((entry) => entry.id), ask.again), () => setPicked(new Set()));
  }

  const toggle = (id: string) =>
    setPicked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <>
      <div className="bar">
        <button disabled={!chosen.length || !invitation || pending} onClick={() => open({ invite: chosen, again: false })}>
          Invite {chosen.length || ""} selected
        </button>
        <p role="status">
          {pending ? "Working…" : result.done} {result.error && <strong>{result.error}</strong>}
        </p>
      </div>

      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select everyone waiting on this page"
                  disabled={!waiting.length}
                  checked={waiting.length > 0 && chosen.length === waiting.length}
                  onChange={(event) => setPicked(new Set(event.target.checked ? waiting.map((entry) => entry.id) : []))}
                />
              </th>
              <th>Email</th>
              <th>Joined</th>
              <th>Invited</th>
              <th>
                <span className="hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td>{!entry.invitedAt && <input type="checkbox" aria-label={`Select ${entry.email}`} checked={picked.has(entry.id)} onChange={() => toggle(entry.id)} />}</td>
                <td>{entry.email}</td>
                <td>{date(entry.createdAt)}</td>
                <td>{entry.invitedAt ? date(entry.invitedAt) : "No"}</td>
                <td className="actions">
                  {entry.invitedAt && invitation && (
                    <button className="link" disabled={pending} aria-label={`Invite ${entry.email} again`} onClick={() => open({ invite: [entry], again: true })}>
                      Invite again
                    </button>
                  )}
                  <button className="link" disabled={pending} aria-label={`Remove ${entry.email}`} onClick={() => open({ remove: entry })}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!entries.length && <p>Nobody here.</p>}
      </div>

      <form
        ref={addForm}
        className="narrow"
        onSubmit={(event) => {
          event.preventDefault();
          const text = String(new FormData(event.currentTarget).get("emails"));
          run(() => add(text), () => addForm.current?.reset());
        }}
      >
        <h2>Add people</h2>
        <label htmlFor="emails">Addresses, on separate lines or with commas</label>
        <textarea id="emails" name="emails" rows={3} required />
        <button disabled={pending}>Add</button>
        <p className="note">They don't get an email until you invite them.</p>
      </form>

      <dialog ref={dialog} aria-labelledby="ask" onClose={() => setAsk(null)}>
        {ask && "remove" in ask && (
          <>
            <h2 id="ask">Remove {ask.remove.email}?</h2>
            <p>The address is deleted from the waiting list. This can't be undone.</p>
          </>
        )}
        {ask && "invite" in ask && invitation && (
          <>
            <h2 id="ask">
              {ask.again ? "Invite again: " : "Invite "}
              {ask.invite.length === 1 ? ask.invite[0]?.email : `${ask.invite.length} people`}
            </h2>
            <p>This email is sent right away:</p>
            <blockquote>
              <strong>{invitation.subject}</strong>
              <p>{invitation.text}</p>
            </blockquote>
          </>
        )}
        <div className="bar">
          <button onClick={confirm}>{ask && "remove" in ask ? "Remove" : "Send"}</button>
          <button className="link" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}
