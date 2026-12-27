"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { techniqueFormSchema, type TechniqueFormValues } from "./schema";
import { CuesEditor } from "./cues-editor";
import { FacetsEditor } from "./facets-editor";
import { RelationsEditor, type RelationRow } from "./relations-editor";



const SECTIONS = [
  "overview",
  "prompt",
  "cues",
  "facets",
  "relations",
  "clinical-notes",
  "consumer-copy",
  "image-prompts",
  "generate-images",
];

export function TechniqueEditForm({
  technique,
  image,
  relations,
  relationOptions,
}: {
  technique: Technique & { variables: TechniqueVariable[]; cues: TechniqueCue[] };
  image: HeroImageRow | null;
  relations: RelationRow[];
  /** Every other technique, for the relation picker. */
  relationOptions: { slug: string; name: string }[];
}) {
  const promptEditorRef = useRef<MDXEditorMethods>(null);

  const form = useForm<TechniqueFormValues>({
    resolver: zodResolver(techniqueFormSchema),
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

  async function save(field: keyof TechniqueFormValues, label: string, value: string) {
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
                technique. Each cue is embedded and matched on its own, so this technique is found by
                its single best-matching cue rather than by an average of all of them — which means
                an extra cue can only add a way to be found, never dilute the others.
              </SectionIntro>
              <CuesEditor techniqueId={technique.id} cues={technique.cues} />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="facets" className="data-open:bg-transparent">
            <AccordionTrigger>Matching facets</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <SectionIntro>
                What decides whether this fits, beyond what the words match. Area and school are a
                clinician&rsquo;s taxonomy and can&rsquo;t carry that load; these can.
              </SectionIntro>
              <FacetsEditor technique={technique} />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="relations" className="data-open:bg-transparent">
            <AccordionTrigger>Relations ({relations.length})</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <SectionIntro>
                Where to go if this one doesn&rsquo;t fit. Search results carry these, so the model
                can pick the right rung of a ladder instead of trusting whichever candidate ranked
                first among near-identical options.
              </SectionIntro>
              <RelationsEditor
                techniqueId={technique.id}
                relations={relations}
                options={relationOptions}
              />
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
