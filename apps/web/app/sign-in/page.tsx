"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { authClient } from "@/lib/auth-client";

export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6">
      <h1 className="text-2xl font-semibold">Sign in</h1>

      {sent ? (
        <p>Check your email for a sign-in link.</p>
      ) : (
        <form
          className="flex flex-col gap-3 w-full max-w-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            await authClient.signIn.magicLink({
              email,
              callbackURL: "/dashboard",
            });
            setSent(true);
          }}
        >
          <Input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Button type="submit">
            <Send /> Send magic link
          </Button>
        </form>
      )}

      <Button
        variant="outline"
        onClick={() =>
          authClient.signIn.social({ provider: "google", callbackURL: "/dashboard" })
        }
      >
        Continue with Google
      </Button>
    </main>
  );
}
