"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { XIcon } from "lucide-react";
import type { Technique, TechniqueVariable } from "@repo/db";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/components/form";
import { Section } from "@repo/ui/components/section";
import type { MDXEditorMethods } from "@mdxeditor/editor";
import { PromptEditor } from "./prompt-editor";
import { PromptVariablesStatus } from "./prompt-variables-status";
import { updateTechniqueField, updateTriggerExamples } from "./actions";

const formSchema = z.object({
  description: z.string().min(1, "Description is required"),
  prompt: z.string().min(1, "Prompt is required"),
  triggerExamples: z.array(z.object({ value: z.string() })),
  evidenceSource: z.string(),
  indications: z.string(),
  contraindications: z.string(),
  tagline: z.string(),
  benefitSummary: z.string(),
  bestForSummary: z.string(),
  safetyNote: z.string(),
});

type FormValues = z.infer<typeof formSchema>;

export function TechniqueEditForm({
  technique,
}: {
  technique: Technique & { variables: TechniqueVariable[] };
}) {
  const promptEditorRef = useRef<MDXEditorMethods>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onBlur",
    defaultValues: {
      description: technique.description,
      prompt: technique.prompt,
      triggerExamples: technique.triggerExamples.map((value) => ({ value })),
      evidenceSource: technique.evidenceSource ?? "",
      indications: technique.indications ?? "",
      contraindications: technique.contraindications ?? "",
      tagline: technique.tagline ?? "",
      benefitSummary: technique.benefitSummary ?? "",
      bestForSummary: technique.bestForSummary ?? "",
      safetyNote: technique.safetyNote ?? "",
    },
  });

  async function save(
    field: keyof Omit<FormValues, "triggerExamples">,
    label: string,
    value: string,
  ) {
    try {
      await updateTechniqueField(technique.id, field, value);
      toast.success(`${label} saved`);
    } catch {
      toast.error(`Failed to save ${label.toLowerCase()}`);
    }
  }

  async function saveTriggerExamples(value: string[]) {
    try {
      await updateTriggerExamples(technique.id, value);
      toast.success("Trigger examples saved");
    } catch {
      toast.error("Failed to save trigger examples");
    }
  }

  const triggerExamples = useFieldArray({ control: form.control, name: "triggerExamples" });

  return (
    <Form {...form}>
      <form className="flex flex-col">
        <Section>
          <Section.Heading>Overview</Section.Heading>
          <Section.Content className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input defaultValue={technique.name} disabled />
            </div>

            <FormField
              control={form.control}
              name="tagline"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tagline</FormLabel>
                  <FormControl>
                    <Input
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("tagline", "Tagline", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("description", "Description", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Prompt</Section.Heading>
          <Section.Content className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="prompt"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div
                      className="rounded-lg border border-input"
                      onBlur={() => {
                        field.onBlur();
                        void save("prompt", "Prompt", promptEditorRef.current?.getMarkdown() ?? field.value);
                      }}
                    >
                      <PromptEditor
                        ref={promptEditorRef}
                        markdown={field.value}
                        onChange={(markdown) => field.onChange(markdown)}
                      />
                    </div>
                  </FormControl>
                  <PromptVariablesStatus prompt={field.value} declaredVariables={technique.variables} />
                  <FormMessage />
                </FormItem>
              )}
            />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Trigger examples</Section.Heading>
          <Section.Intro>
            Examples of what a user might write in chat that should trigger this technique.
          </Section.Intro>
          <Section.Content className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              {triggerExamples.fields.map((item, index) => (
                <FormField
                  key={item.id}
                  control={form.control}
                  name={`triggerExamples.${index}.value`}
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center gap-1.5">
                        <FormControl>
                          <Input
                            name={field.name}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={() => {
                              field.onBlur();
                              void saveTriggerExamples(
                                form.getValues("triggerExamples").map((v) => v.value),
                              );
                            }}
                          />
                        </FormControl>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete trigger example"
                          onClick={() => {
                            const next = form
                              .getValues("triggerExamples")
                              .filter((_, i) => i !== index)
                              .map((v) => v.value);
                            triggerExamples.remove(index);
                            void saveTriggerExamples(next);
                          }}
                        >
                          <XIcon />
                        </Button>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              className="self-start"
              onClick={() => triggerExamples.append({ value: "" })}
            >
              Add trigger example
            </Button>
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Clinical notes</Section.Heading>
          <Section.Content className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="evidenceSource"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Evidence source</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("evidenceSource", "Evidence source", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="indications"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Indications</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("indications", "Indications", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="contraindications"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contraindications</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("contraindications", "Contraindications", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Consumer copy</Section.Heading>
          <Section.Content className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="benefitSummary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Why it works</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("benefitSummary", "Why it works", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="bestForSummary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Good for</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("bestForSummary", "Good for", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="safetyNote"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Not the right fit if...</FormLabel>
                  <FormControl>
                    <Textarea
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={(event) => {
                        field.onBlur();
                        void save("safetyNote", "Safety note", event.target.value);
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Section.Content>
        </Section>
      </form>
    </Form>
  );
}
