"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Loader2 } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import { submitOnboarding } from "./actions";

const schema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(100, "That name is too long."),
});

type FormValues = z.infer<typeof schema>;

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: defaultName,
    },
  });

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    try {
      const result = await submitOnboarding(values);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      router.push("/you");
    } catch {
      toast.error("Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <Heading as="h1">Welcome — what should we call you?</Heading>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Your name</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Alex" autoFocus disabled={submitting} {...field} />
                </FormControl>
                <FormDescription>This is how we&apos;ll greet you in the app.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : <ArrowRight />}
            Continue
          </Button>
        </form>
      </Form>
    </div>
  );
}
