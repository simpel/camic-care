"use client";

import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ConfirmDialog } from "@repo/ui/components/confirm-dialog";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">It works.</h1>
      <ConfirmDialog
        trigger={<Button variant="outline">Open dialog</Button>}
        title="Confirm"
        description="This proves the shadcn/Base UI pipeline works end to end."
        onConfirm={() => {}}
      />
    </main>
  );
}
