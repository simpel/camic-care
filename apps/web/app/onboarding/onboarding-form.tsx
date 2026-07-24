"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { submitOnboarding } from "./actions";

const schema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(100, "That name is too long."),
  reportCadence: z.enum(["weekly", "monthly", "off"]),
  checkinReminders: z.boolean(),
  weeklyCheckin: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

export function OnboardingForm({
  defaultName,
  email,
}: {
  defaultName: string;
  email: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: defaultName,
      reportCadence: "weekly",
      checkinReminders: false,
      weeklyCheckin: false,
    },
  });

  async function goToPreferences() {
    // Only advance once the name step is valid.
    const ok = await form.trigger("name");
    if (ok) setStep(2);
  }

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    try {
      const result = await submitOnboarding(values);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      router.push("/you");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Step {step} of 2
        </p>
        <h1 className="text-2xl font-semibold">
          {step === 1 ? "Welcome — what should we call you?" : "How should we keep in touch?"}
        </h1>
        {step === 2 && email && (
          <p className="text-muted-foreground text-sm">
            We&apos;ll send these to <span className="text-foreground font-medium">{email}</span>.
          </p>
        )}
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
          {step === 1 ? (
            <>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Your name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Alex" autoFocus {...field} />
                    </FormControl>
                    <FormDescription>This is how we&apos;ll greet you in the app.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="button" onClick={goToPreferences}>
                Continue
              </Button>
            </>
          ) : (
            <>
              <FormField
                control={form.control}
                name="reportCadence"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Progress report email</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="off">Don&apos;t send it</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>A gentle recap of your recent activity.</FormDescription>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="checkinReminders"
                render={({ field }) => (
                  <FormItem>
                    <label className="border-input hover:bg-accent/40 flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors">
                      <FormControl>
                        <input
                          type="checkbox"
                          className="accent-primary mt-0.5 size-4"
                          checked={field.value}
                          onChange={(e) => field.onChange(e.target.checked)}
                        />
                      </FormControl>
                      <span className="flex flex-col gap-1">
                        <span className="text-sm font-medium">Check-in reminders</span>
                        <span className="text-muted-foreground text-sm">
                          A nudge when you haven&apos;t checked in for a while.
                        </span>
                      </span>
                    </label>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="weeklyCheckin"
                render={({ field }) => (
                  <FormItem>
                    <label className="border-input hover:bg-accent/40 flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors">
                      <FormControl>
                        <input
                          type="checkbox"
                          className="accent-primary mt-0.5 size-4"
                          checked={field.value}
                          onChange={(e) => field.onChange(e.target.checked)}
                        />
                      </FormControl>
                      <span className="flex flex-col gap-1">
                        <span className="text-sm font-medium">Weekly mood check-in</span>
                        <span className="text-muted-foreground text-sm">
                          A short weekly email to log how you&apos;re feeling in one tap.
                        </span>
                      </span>
                    </label>
                  </FormItem>
                )}
              />

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
                <Button type="submit" disabled={submitting} className="flex-1">
                  {submitting && <Loader2 className="animate-spin" />}
                  Finish
                </Button>
              </div>
            </>
          )}
        </form>
      </Form>
    </div>
  );
}
