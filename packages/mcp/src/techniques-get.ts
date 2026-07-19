import { prisma } from "@repo/db";
import { requestContext } from "./request-context";
import { techniqueUrl } from "./site-url";

export type TechniqueDetail = {
  slug: string;
  name: string;
  description: string;
  prompt: string;
  category: string;
  school: string;
  indications: string | null;
  contraindications: string | null;
  triggerExamples: string[];
  url: string;
  variables: {
    name: string;
    label: string;
    type: string;
    description: string;
    required: boolean;
    options: string[];
  }[];
};

export async function getTechnique(
  slug: string,
): Promise<TechniqueDetail | null> {
  const technique = await prisma.technique.findUnique({
    where: { slug },
    include: {
      category: true,
      school: true,
      variables: { orderBy: { order: "asc" } },
    },
  });
  if (!technique) return null;

  const userId = requestContext.getStore()?.userId;

  await prisma.$transaction([
    prisma.technique.update({
      where: { slug },
      data: { usageCount: { increment: 1 } },
    }),
    ...(userId
      ? [prisma.techniqueUsage.create({ data: { userId, techniqueId: technique.id } })]
      : []),
  ]);

  return {
    slug: technique.slug,
    name: technique.name,
    description: technique.description,
    prompt: technique.prompt,
    category: technique.category.name,
    school: technique.school.name,
    indications: technique.indications,
    contraindications: technique.contraindications,
    triggerExamples: technique.triggerExamples,
    url: techniqueUrl(technique.slug),
    variables: technique.variables.map((v) => ({
      name: v.name,
      label: v.label,
      type: v.type,
      description: v.description,
      required: v.required,
      options: v.options,
    })),
  };
}
