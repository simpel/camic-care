"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@repo/ui/components/form";
import {
  MODEL_CATALOG,
  MODEL_LABELS,
  estimateCostUsd,
  buildHeroImagePrompt,
  type ArticleImageModelId,
} from "@repo/ai/admin-image";
import { generateHeroImagesSchema, MODEL_VALUES, type ContentKind, type GenerateHeroImagesValues } from "./schema";
import { generateHeroImages } from "./actions";
import { HeroImageThumbnail, type HeroImageRow } from "./hero-image-thumbnail";

const GENERATE_TOAST = "generate-hero-image";

export function HeroImageGenerator({
  kind,
  id,
  title,
  prompt,
  image,
}: {
  kind: ContentKind;
  id: string;
  title: string;
  prompt: string | null;
  image: HeroImageRow | null;
}) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const form = useForm<GenerateHeroImagesValues>({
    resolver: zodResolver(generateHeroImagesSchema),
    defaultValues: { kind, id, model: "imagen-4-ultra" },
  });

  const pending = form.formState.isSubmitting;
  const model = form.watch("model");
  const estimatedCost = estimateCostUsd(model, 1);
  const hasPrompt = Boolean(prompt);

  async function onSubmit(values: GenerateHeroImagesValues) {
    setErrorMessage(null);
    toast.loading("Generating image…", { id: GENERATE_TOAST });

    try {
      const result = await generateHeroImages(values);
      if (result.status === "ok") {
        toast.success("Generated image.", { id: GENERATE_TOAST });
      } else {
        setErrorMessage(result.message);
        toast.error(result.message, { id: GENERATE_TOAST });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Generation failed.";
      setErrorMessage(message);
      toast.error(message, { id: GENERATE_TOAST });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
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
                    {MODEL_VALUES.map((modelId) => (
                      <SelectItem key={modelId} value={modelId}>
                        {MODEL_LABELS[modelId as ArticleImageModelId]} · $
                        {MODEL_CATALOG[modelId as ArticleImageModelId].costPerImageUsd.toFixed(2)}/image
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {prompt && (
            <div className="flex flex-col gap-2">
              <span className="text-sm text-muted-foreground">Prompt sent to the model</span>
              <p className="rounded-md border bg-muted/40 p-3 text-xs whitespace-pre-wrap text-muted-foreground">
                {buildHeroImagePrompt(kind, prompt)}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              est. <span className="tabular-nums">${estimatedCost.toFixed(2)}</span> ({MODEL_LABELS[model]})
              {!hasPrompt && " — set a prompt above first"}
            </p>
            <Button type="submit" disabled={pending || !hasPrompt}>
              {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {pending ? "Generating…" : "Generate"}
            </Button>
          </div>

          {errorMessage && <p className="text-sm text-destructive">{errorMessage}</p>}
        </form>
      </Form>

      {image && (
        <div className="w-full max-w-sm">
          <HeroImageThumbnail title={title} row={image} />
        </div>
      )}
    </div>
  );
}
