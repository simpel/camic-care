import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { Heading } from "@repo/ui/components/heading";
import { TechniqueEditForm } from "../../../../src/features/techniques/slug/edit/technique-edit-form";

export const metadata: Metadata = privatePageMetadata({ title: "Edit technique" });

export default async function TechniqueEditPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!session) {
    redirect(signInUrl(h.get(PATHNAME_HEADER)));
  }
  if (!isAdminSession(session)) {
    notFound();
  }

  const technique = await prisma.technique.findUnique({
    where: { slug },
    include: { variables: { orderBy: { order: "asc" } } },
  });
  if (!technique) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-4">
      <Heading as="h1" size="h3">Edit {technique.name}</Heading>
      <TechniqueEditForm technique={technique} />
    </div>
  );
}
