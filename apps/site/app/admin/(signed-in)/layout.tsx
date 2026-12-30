import type { ReactNode } from "react";
import { Brand } from "../../../components/page.tsx";
import { signOut } from "../sign-in/actions.ts";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header>
        <Brand href="/admin" />
        <nav aria-label="Admin">
          <a href="/admin/waiting-list">Waiting list</a>
          <a href="/admin/ai">AI use</a>
          <a href="/admin/prompts">Prompts</a>
          <a href="/admin/evals">Evals</a>
        </nav>
        <form action={signOut}>
          <button className="link">Sign out</button>
        </form>
      </header>
      <main>{children}</main>
    </>
  );
}
