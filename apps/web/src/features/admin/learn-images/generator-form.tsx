"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Checkbox } from "@repo/ui/shadcn/components/ui/checkbox";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import {
  VIEWPORT_LABELS,
  MODE_LABELS,
  MODEL_CATALOG,
  MODEL_LABELS,
  estimateCostUsd,
  buildArticleImagePrompt,
  type ArticleViewport,
  type ArticleImageMode,
  type ArticleImageModelId,
} from "@repo/ai/admin-image";
import type { Article } from "@/lib/learn";
import {
  generateArticleImagesSchema,
  VIEWPORT_VALUES,
  MODE_VALUES,
  MODEL_VALUES,
  type GenerateArticleImagesValues,
} from "./schema";
import { generateArticleImages, type GenerateSlotResult } from "./actions";

const GENERATE_TOAST = "generate-article-images";

export function LearnImageGeneratorForm({ articles }: { articles: Article[] }) {
  const [lastResults, setLastResults] = useState<GenerateSlotResult[] | null>(null);

  const form = useForm<GenerateArticleImagesValues>({
    resolver: zodResolver(generateArticleImagesSchema),
    defaultValues: {
      slug: "",
      motif: "",
      viewports: ["desktop"],
      modes: ["light"],
      model: "imagen-4-ultra",
    },
  });

  const pending = form.formState.isSubmitting;
  const viewports = form.watch("viewports");
  const modes = form.watch("modes");
  const model = form.watch("model");
  const motif = form.watch("motif");
  const imageCount = viewports.length * modes.length;
  const estimatedCost = estimateCostUsd(model, imageCount);

  async function onSubmit(values: GenerateArticleImagesValues) {
    setLastResults(null);
    toast.loading(`Generating ${imageCount} image${imageCount === 1 ? "" : "s"}…`, {
      id: GENERATE_TOAST,
    });

    try {
      const { results } = await generateArticleImages(values);
      setLastResults(results);
      const failed = results.filter((r) => r.status === "error");
      if (failed.length === 0) {
        toast.success(`Generated ${results.length} image${results.length === 1 ? "" : "s"}.`, {
          id: GENERATE_TOAST,
        });
        form.reset({ ...values, motif: "" });
      } else if (failed.length === results.length) {
        toast.error("Generation failed.", { id: GENERATE_TOAST });
      } else {
        toast.error(`${failed.length} of ${results.length} images failed.`, {
          id: GENERATE_TOAST,
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Generation failed.", {
        id: GENERATE_TOAST,
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <FormField
          control={form.control}
          name="slug"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Article</FormLabel>
              <Select value={field.value} onValueChange={field.onChange} disabled={pending}>
                <FormControl>
                  <SelectTrigger className="w-full sm:w-96">
                    <SelectValue placeholder="Choose a /learn article" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {articles.map((article) => (
                    <SelectItem key={article.slug} value={article.slug}>
                      {article.category} · {article.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="motif"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Motif</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="e.g. a lone lighthouse holding steady against a rolling sea at dusk"
                  disabled={pending}
                  rows={3}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="model"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Model</FormLabel>
              <Select value={field.value} onValueChange={field.onChange} disabled={pending}>
                <FormControl>
                  <SelectTrigger className="w-full sm:w-72">
                    <SelectValue placeholder="Choose a model" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {MODEL_VALUES.map((id) => (
                    <SelectItem key={id} value={id}>
                      {MODEL_LABELS[id as ArticleImageModelId]} · $
                      {MODEL_CATALOG[id as ArticleImageModelId].costPerImageUsd.toFixed(2)}/image
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="viewports"
          render={() => (
            <FormItem>
              <FormLabel>Viewport</FormLabel>
              <div className="flex flex-col gap-2">
                {VIEWPORT_VALUES.map((viewport) => (
                  <FormField
                    key={viewport}
                    control={form.control}
                    name="viewports"
                    render={({ field }) => {
                      const checked = field.value.includes(viewport);
                      return (
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`viewport-${viewport}`}
                            checked={checked}
                            disabled={pending}
                            onCheckedChange={(isChecked) => {
                              field.onChange(
                                isChecked
                                  ? [...field.value, viewport]
                                  : field.value.filter((v: ArticleViewport) => v !== viewport),
                              );
                            }}
                          />
                          <Label htmlFor={`viewport-${viewport}`} className="font-normal">
                            {VIEWPORT_LABELS[viewport]}
                          </Label>
                        </div>
                      );
                    }}
                  />
                ))}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="modes"
          render={() => (
            <FormItem>
              <FormLabel>Mode</FormLabel>
              <div className="flex flex-col gap-2">
                {MODE_VALUES.map((mode) => (
                  <FormField
                    key={mode}
                    control={form.control}
                    name="modes"
                    render={({ field }) => {
                      const checked = field.value.includes(mode);
                      return (
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`mode-${mode}`}
                            checked={checked}
                            disabled={pending}
                            onCheckedChange={(isChecked) => {
                              field.onChange(
                                isChecked
                                  ? [...field.value, mode]
                                  : field.value.filter((m: ArticleImageMode) => m !== mode),
                              );
                            }}
                          />
                          <Label htmlFor={`mode-${mode}`} className="font-normal">
                            {MODE_LABELS[mode]}
                          </Label>
                        </div>
                      );
                    }}
                  />
                ))}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        {motif.trim().length > 0 && (
          <div className="flex flex-col gap-2">
            <Label className="text-sm">Prompt sent to the model</Label>
            {modes.map((mode) => (
              <div key={mode} className="flex flex-col gap-1">
                {modes.length > 1 && (
                  <span className="text-xs text-muted-foreground">{MODE_LABELS[mode]}</span>
                )}
                <p className="rounded-md border bg-muted/40 p-3 text-xs whitespace-pre-wrap text-muted-foreground">
                  {buildArticleImagePrompt(motif, mode)}
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {imageCount} image{imageCount === 1 ? "" : "s"} · est.{" "}
            <span className="tabular-nums">${estimatedCost.toFixed(2)}</span>{" "}
            ({MODEL_LABELS[model]})
          </p>
          <Button type="submit" disabled={pending || imageCount === 0}>
            {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {pending ? "Generating…" : "Generate"}
          </Button>
        </div>

        {lastResults && lastResults.some((r) => r.status === "error") && (
          <ul className="flex flex-col gap-1 text-sm text-destructive">
            {lastResults
              .filter((r) => r.status === "error")
              .map((r) => (
                <li key={`${r.viewport}-${r.mode}`}>
                  {VIEWPORT_LABELS[r.viewport]} · {MODE_LABELS[r.mode]}: {r.message}
                </li>
              ))}
          </ul>
        )}
      </form>
    </Form>
  );
}
