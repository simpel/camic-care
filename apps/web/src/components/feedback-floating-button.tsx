"use client";

import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { FeedbackDialog } from "./feedback-dialog";

export function FeedbackFloatingButton({ shareFeedbackData }: { shareFeedbackData: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        className="fixed bottom-4 left-4 z-50 rounded-full shadow-md gap-2"
        onClick={() => setOpen(true)}
      >
        <MessageSquare className="size-4" />
        Feedback
      </Button>
      <FeedbackDialog open={open} onOpenChange={setOpen} defaultShareData={shareFeedbackData} />
    </>
  );
}
