import type { Metadata } from "next";
import { Brand } from "../../../components/page.tsx";
import { SignInForm } from "./form.tsx";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <header>
        <Brand />
      </header>
      <main>
        <h1>Sign in to the admin</h1>
        <SignInForm />
      </main>
    </>
  );
}
