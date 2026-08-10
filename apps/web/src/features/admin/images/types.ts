import type { ArticleImageRow } from "@repo/db/queries";
import type { ContentKind } from "@/src/features/admin/hero-images/schema";

export type ContentRecord = {
  id: string;
  kind: ContentKind;
  title: string;
  subtitle: string;
  slug: string;
  prompt: string | null;
  /** `TechniqueImageRow` is structurally identical to `ArticleImageRow` —
   * both come from the same (slug → one row) shape, see each row type's
   * doc comment. `null` when nothing's been generated for this record yet. */
  image: ArticleImageRow | null;
};

export type GalleryImage = ArticleImageRow & {
  kind: ContentKind;
  title: string;
  /** `undefined` when the row's stored `model` (a Gateway id) doesn't
   * resolve against `MODEL_CATALOG` — shown as "cost unknown" rather than
   * silently treated as free. */
  costUsd: number | undefined;
};
