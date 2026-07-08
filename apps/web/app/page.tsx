import Link from "next/link";
import { LogIn } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">It works.</h1>
      <Button render={<Link href="/sign-in" />}>
        <LogIn /> Log in
      </Button>
    </main>
  );
}
