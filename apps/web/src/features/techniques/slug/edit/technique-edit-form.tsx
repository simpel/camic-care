"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Technique, TechniqueCue, TechniqueVariable } from "@repo/db";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/components/form";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/shadcn/components/ui/accordion";
import { SectionIntro } from "@repo/ui/components/section";
import type { MDXEditorMethods } from "@mdxeditor/editor";
import { HeroImageGenerator } from "@/src/features/admin/hero-images/hero-image-generator";
import type { HeroImageRow } from "@/src/features/admin/hero-images/hero-image-thumbnail";
import { PromptEditor } from "./prompt-editor";
import { PromptVariablesStatus } from "./prompt-variables-status";
import { updateTechniqueField } from "./actions";

/** Ordered to read as a checklist rather than alphabetically: the four authored
 * registers first, then the two derived from the technique's own prose. A
 * technique with no `somatic` or `behavior` cues is missing the shapes real
 * messages most often arrive in, and that gap should be visible at a glance. */
const CUE_KIND_ORDER = [
  "utterance",
  "somatic",
  "behavior",
  "situation",
  "indication",
  "summary",
] as const;

const CUE_KIND_LABELS: Record<(typeof CUE_KIND_ORDER)[number], string> = {
  utterance: "What they might write",
  somatic: "Body only",
  behavior: "Behaviour only",
  situation: "Situation only",
  indication: "Derived from indications",
  summary: "Derived from tagline / best for",
};

const formSchema = z.object({
  description: z.string().min(1, "Description is required"),
  prompt: z.string().min(1, "Prompt is required"),
  evidenceSource: z.string(),
  indications: z.string(),
  contraindications: z.string(),
  tagline: z.string(),
  benefitSummary: z.string(),
  bestForSummary: z.string(),
  safetyNote: z.string(),
  differentiator: z.string(),
  imagePrompt: z.string(),
});

type FormValues = z.infer<typeof formSchema>;

const SECTIONS = [
  "overview",
  "prompt",
  "cues",
  "clinical-notes",
  "consumer-copy",
  "image-prompts",
  "generate-images",
];

export function TechniqueEditForm({
  technique,
  image,
}: {
  technique: Technique & { variables: TechniqueVariable[]; cues: TechniqueCue[] };
  image: HeroImageRow | null;
}) {
  const promptEditorRef = useRef<MDXEditorMethods>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onBlur",
    defaultValues: {
      description: technique.description,
      prompt: technique.prompt,
      evidenceSource: technique.evidenceSource ?? "",
      indications: technique.indications ?? "",
      contraindications: technique.contraindications ?? "",
      tagline: technique.tagline ?? "",
      benefitSummary: technique.benefitSummary ?? "",
      bestForSummary: technique.bestForSummary ?? "",
      safetyNote: technique.safetyNote ?? "",
      differentiator: technique.differentiator ?? "",
      imagePrompt: technique.imagePrompt ?? "",
    },
  });

  async function save(field: keyof FormValues, label: string, value: string) {
    try {
      await updateTechniqueField(technique.id, field, value);
      toast.success(`${label} saved`);
    } catch {
      toast.error(`Failed to save ${label.toLowerCase()}`);
    }
  }

  return (
    <Form {...form}>
      <div className="flex flex-col">
        <Accordion multiple defaultValue={SECTIONS} className="mb-12">
          <AccordionItem value="overview" className="data-open:bg-transparent">
            <AccordionTrigger>Overview</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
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
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="prompt" className="data-open:bg-transparent">
            <AccordionTrigger>Prompt</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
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
                          void save(
                            "prompt",
                            "Prompt",
                            promptEditorRef.current?.getMarkdown() ?? field.value,
                          );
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
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="cues" className="data-open:bg-transparent">
            <AccordionTrigger>Search cues ({technique.cues.length})</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <SectionIntro>
                What someone might write, or the state they might describe, that should surface this
                technique. Each cue is embedded individually and matched on its own, so a technique
                is found by its best-matching cue rather than by an average of all of them. Read-only
                here — cues are edited, reviewed and measured together across the whole catalogue.
              </SectionIntro>
              {technique.cues.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No cues yet. This technique will not be found by search until it has some.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {CUE_KIND_ORDER.filter((kind) =>
                    technique.cues.some((cue) => cue.kind === kind),
                  ).map((kind) => (
                    <div key={kind} className="flex flex-col gap-1.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {CUE_KIND_LABELS[kind]}
                      </p>
                      <ul className="flex flex-col gap-1">
                        {technique.cues
                          .filter((cue) => cue.kind === kind)
                          .map((cue) => (
                            <li
                              key={cue.id}
                              className="flex items-baseline justify-between gap-3 text-sm"
                            >
                              <span className="text-foreground">{cue.text}</span>
                              {!cue.reviewedAt && (
                                <span className="shrink-0 text-xs text-muted-foreground">
                                  unreviewed
                                </span>
                              )}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="clinical-notes" className="data-open:bg-transparent">
            <AccordionTrigger>Clinical notes</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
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
              <FormField
                control={form.control}
                name="differentiator"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Differentiator</FormLabel>
                    <SectionIntro>
                      When to choose this over its near neighbours. Returned in search results so
                      the model picks between candidates rather than trusting the top one.
                    </SectionIntro>
                    <FormControl>
                      <Textarea
                        name={field.name}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={(event) => {
                          field.onBlur();
                          void save("differentiator", "Differentiator", event.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="consumer-copy" className="data-open:bg-transparent">
            <AccordionTrigger>Consumer copy</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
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
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="image-prompts" className="data-open:bg-transparent">
            <AccordionTrigger>Image prompt</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <SectionIntro>
                What an invented product photo for this technique should depict — same
                design-language template as /learn article images, framed as an instrument rather
                than a metaphor. One image is generated and used everywhere this technique&rsquo;s
                image appears.
              </SectionIntro>

              <FormField
                control={form.control}
                name="imagePrompt"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Textarea
                        rows={3}
                        placeholder="e.g. A small, palm-sized object with taut, spring-tensioned lines..."
                        name={field.name}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={(event) => {
                          field.onBlur();
                          void save("imagePrompt", "Image prompt", event.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="generate-images" className="data-open:bg-transparent">
            <AccordionTrigger>Generate image</AccordionTrigger>
            <AccordionContent>
              <HeroImageGenerator
                kind="technique"
                id={technique.id}
                title={technique.name}
                prompt={form.watch("imagePrompt")}
                image={image}
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </Form>
  );
}
