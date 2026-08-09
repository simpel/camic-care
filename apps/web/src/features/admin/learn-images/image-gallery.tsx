import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";
import type { ArticleImageRow } from "@repo/db/queries";
import type { Article } from "@/lib/learn";
import { ArticleImageThumbnail } from "./image-lightbox";

export function ArticleImageGallery({
  articles,
  imagesBySlug,
}: {
  articles: Article[];
  imagesBySlug: Map<string, ArticleImageRow[]>;
}) {
  const withImages = articles.filter((article) => imagesBySlug.has(article.slug));

  if (withImages.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No images generated yet — pick an article above to start.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {withImages.map((article) => (
        <Card key={article.slug}>
          <CardHeader>
            <CardTitle className="text-sm font-medium">{article.title}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              {(imagesBySlug.get(article.slug) ?? []).map((row) => (
                <ArticleImageThumbnail
                  key={`${row.viewport}-${row.mode}`}
                  title={article.title}
                  row={row}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
