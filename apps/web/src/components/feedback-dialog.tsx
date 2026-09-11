"use client";

import { useState } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/shadcn/components/ui/dialog";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Checkbox } from "@repo/ui/shadcn/components/ui/checkbox";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/shadcn/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@repo/ui/shadcn/components/ui/command";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/shadcn/components/ui/toggle-group";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { submitFeedback } from "../actions/feedback";

const CATEGORIES = [
  { value: "general", label: "General Feedback" },
  { value: "bug", label: "Bug Report" },
  { value: "feature", label: "Feature Request" },
  { value: "question", label: "Question" },
];

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultShareData?: boolean;
}

export function FeedbackDialog({ open, onOpenChange, defaultShareData = true }: FeedbackDialogProps) {
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<string>("general");
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const [rating, setRating] = useState<string[]>([]);
  const [shareData, setShareData] = useState(defaultShareData);
  const [isSubmitting, setIsSubmitting] = useState(false);


  async function handleSubmit() {
    if (!content.trim()) return;

    setIsSubmitting(true);
    const toastId = toast.loading("Sending feedback...");

    try {
      const result = await submitFeedback(
        content,
        window.location.href,
        window.navigator.userAgent,
        `${window.innerWidth}x${window.innerHeight}`,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window.navigator as any).userAgentData?.platform || window.navigator.platform || "Unknown",
        category,
        rating.length > 0 && rating[0] ? parseInt(rating[0]) : null,
        shareData
      );
      // The action validates and rate-limits server-side and reports back
      // rather than throwing, so a refusal has to be surfaced here — otherwise
      // a rejected submission toasted as sent and cleared the form.
      if (!result.ok) {
        toast.error(result.error, { id: toastId });
        return;
      }
      toast.success("Feedback sent! Thank you.", { id: toastId });
      onOpenChange(false);
      setContent("");
      setRating([]);
      setCategory("general");
    } catch (err) {
      console.error("[feedback] failed to submit", err);
      toast.error("Couldn't send feedback. Try again.", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Send Feedback</DialogTitle>
          <DialogDescription>
            Tell us what you think! We read every message.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-4">
          <div className="flex flex-col gap-3">
            <Label>How was your experience?</Label>
            <ToggleGroup value={rating} onValueChange={setRating} className="justify-start gap-2">
              <ToggleGroupItem value="1" aria-label="1 star" className="text-2xl px-2">😡</ToggleGroupItem>
              <ToggleGroupItem value="2" aria-label="2 stars" className="text-2xl px-2">🙁</ToggleGroupItem>
              <ToggleGroupItem value="3" aria-label="3 stars" className="text-2xl px-2">😐</ToggleGroupItem>
              <ToggleGroupItem value="4" aria-label="4 stars" className="text-2xl px-2">🙂</ToggleGroupItem>
              <ToggleGroupItem value="5" aria-label="5 stars" className="text-2xl px-2">😍</ToggleGroupItem>
            </ToggleGroup>
          </div>
          
          <div className="flex flex-col gap-3">
            <Label>Category</Label>
            <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
              <PopoverTrigger render={<Button variant="outline" role="combobox" aria-expanded={comboboxOpen} className="justify-between" />}>
                {category
                  ? CATEGORIES.find((c) => c.value === category)?.label
                  : "Select a category..."}
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </PopoverTrigger>
              <PopoverContent className="p-0">
                <Command>
                  <CommandInput placeholder="Search category..." />
                  <CommandList>
                    <CommandEmpty>No category found.</CommandEmpty>
                    <CommandGroup>
                      {CATEGORIES.map((c) => (
                        <CommandItem
                          key={c.value}
                          value={c.value}
                          onSelect={(currentValue) => {
                            setCategory(currentValue === category ? "" : currentValue);
                            setComboboxOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              category === c.value ? "opacity-100" : "opacity-0"
                            )}
                          />
                          {c.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex flex-col gap-3">
            <Label>Message</Label>
            <Textarea
              placeholder="Tell us more..."
              className="min-h-[100px]"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="share-data"
              checked={shareData}
              onCheckedChange={(c) => setShareData(!!c)}
            />
            <Label
              htmlFor="share-data"
              className="text-sm font-normal leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              Allow the team to view my user data (e.g., chat sessions) to help reproduce and understand issues.
            </Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || !content.trim()}>
            {isSubmitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
