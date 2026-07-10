import Link from "next/link";
import { LogIn } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-12 px-4 text-center">
      <div className="flex max-w-md flex-col gap-4">
        <h1 className="text-4xl font-semibold">Therapy</h1>
        <p className="text-muted-foreground text-base">
          A guide through therapeutic techniques, right inside Claude.
        </p>
      </div>
      <Button render={<Link href="/sign-in" />} nativeButton={false}>
        <LogIn /> Log in
      </Button>
    </main>
  );
}
