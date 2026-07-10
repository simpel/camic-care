import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@repo/db";
import { auth } from "@/lib/auth";
import { TechniqueEditForm } from "./technique-edit-form";

export default async function TechniqueEditPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/sign-in");
  }
  if (session.user.role !== "admin") {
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
      <h1 className="text-xl font-semibold">Edit {technique.name}</h1>
      <TechniqueEditForm technique={technique} />
    </div>
  );
}
