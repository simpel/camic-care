"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import { joinWaitlist } from "./actions";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

type FormValues = z.infer<typeof schema>;

export function JoinWaitlistForm() {
  const [joined, setJoined] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const pending = form.formState.isSubmitting;

  async function onSubmit(values: FormValues) {
    const result = await joinWaitlist(values.email);
    if (result.status === "error") {
      toast.error(result.message);
      return;
    }
    setJoined(true);
  }

  if (joined) {
    return (
      <p className="text-accent-foreground/80 text-sm">
        You&apos;re on the list — we&apos;ll email you when it&apos;s your turn.
      </p>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-3 sm:flex-row sm:items-start"
      >
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem className="sm:max-w-xs">
              <FormControl>
                <Input
                  type="email"
                  placeholder="carl.jung@example.com"
                  aria-label="Email"
                  disabled={pending}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          {pending ? "Joining…" : "Join the waiting list"}
        </Button>
      </form>
    </Form>
  );
}
