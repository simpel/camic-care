import { getHeroImageFile } from "@repo/db/queries";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; slug: string; file: string }> },
) {
  const { kind, slug, file } = await params;
  const image = await getHeroImageFile(kind, slug, file.split(".")[0] ?? "");
  if (!image) return new Response("Not found", { status: 404 });

  return new Response(image.data, {
    headers: {
      "Content-Type": image.mediaType,
      // The path contains a content hash, so it never changes meaning.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
