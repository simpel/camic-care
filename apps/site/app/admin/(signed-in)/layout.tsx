import type { ReactNode } from "react";
import { Brand } from "../../../components/page.tsx";
import { signOut } from "../sign-in/actions.ts";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header>
        <Brand href="/admin" />
        <form action={signOut}>
          <button className="link">Sign out</button>
        </form>
      </header>
      <main>{children}</main>
    </>
  );
}
