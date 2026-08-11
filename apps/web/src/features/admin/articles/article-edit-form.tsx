"use client";

import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Article } from "@repo/db";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@repo/ui/components/form";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/shadcn/components/ui/accordion";
import { SectionIntro } from "@repo/ui/components/section";
import { ARTICLE_CATEGORY_VALUES } from "@/lib/articles";
import { HeroImageGenerator } from "@/src/features/admin/hero-images/hero-image-generator";
import type { HeroImageRow } from "@/src/features/admin/hero-images/hero-image-thumbnail";
import { updateArticleField, updateArticleReadMinutes } from "./actions";

const formSchema = z.object({
  title: z.string().min(1, "Title is required"),
  hook: z.string().min(1, "Hook is required"),
  tagline: z.string().min(1, "Tagline is required"),
  category: z.enum(ARTICLE_CATEGORY_VALUES),
  readMinutes: z.string().regex(/^[1-9]\d*$/, "Enter a whole number of minutes"),
  imagePrompt: z.string(),
});

type FormValues = z.infer<typeof formSchema>;

const SECTIONS = ["overview", "card-copy", "image-prompts", "generate-images"];

export function ArticleEditForm({ article, image }: { article: Article; image: HeroImageRow | null }) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onBlur",
    defaultValues: {
      title: article.title,
      hook: article.hook,
      tagline: article.tagline,
      category: article.category as FormValues["category"],
      readMinutes: String(article.readMinutes),
      imagePrompt: article.imagePrompt ?? "",
    },
  });

  async function save(field: keyof Omit<FormValues, "readMinutes">, label: string, value: string) {
    try {
      await updateArticleField(article.id, field, value);
      toast.success(`${label} saved`);
    } catch {
      toast.error(`Failed to save ${label.toLowerCase()}`);
    }
  }

  async function saveReadMinutes(value: string) {
    try {
      await updateArticleReadMinutes(article.id, Number(value));
      toast.success("Read time saved");
    } catch {
      toast.error("Failed to save read time");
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
                <Label>Slug</Label>
                <Input defaultValue={article.slug} disabled />
              </div>

              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input
                        name={field.name}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={(event) => {
                          field.onBlur();
                          void save("title", "Title", event.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        if (value === null) return;
                        field.onChange(value);
                        void save("category", "Category", value);
                      }}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full sm:w-48">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ARTICLE_CATEGORY_VALUES.map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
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
                name="readMinutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Read minutes</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        className="w-full sm:w-32"
                        name={field.name}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={(event) => {
                          field.onBlur();
                          if (formSchema.shape.readMinutes.safeParse(event.target.value).success) {
                            void saveReadMinutes(event.target.value);
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="card-copy" className="data-open:bg-transparent">
            <AccordionTrigger>Card copy</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <SectionIntro>Shown on the /library/articles index and homepage cards.</SectionIntro>

              <FormField
                control={form.control}
                name="hook"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Hook</FormLabel>
                    <FormControl>
                      <Input
                        name={field.name}
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={(event) => {
                          field.onBlur();
                          void save("hook", "Hook", event.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="tagline"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tagline</FormLabel>
                    <FormControl>
                      <Textarea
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
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="image-prompts" className="data-open:bg-transparent">
            <AccordionTrigger>Image prompt</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              <SectionIntro>
                What the invented product photo for this article should depict — fed into the
                shared design-language template below as the &ldquo;what&rdquo;. One image is
                generated and used everywhere the article&rsquo;s image appears.
              </SectionIntro>

              <FormField
                control={form.control}
                name="imagePrompt"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Textarea
                        rows={3}
                        placeholder="e.g. A small, palm-sized object with taut, spring-tensioned lines and one deliberately sharp facet..."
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
                kind="article"
                id={article.id}
                title={article.title}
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
