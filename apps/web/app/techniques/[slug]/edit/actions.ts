"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { auth } from "@/lib/auth";

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.role !== "admin") {
    throw new Error("Forbidden");
  }
}

const EDITABLE_TEXT_FIELDS = [
  "description",
  "prompt",
  "evidenceSource",
  "indications",
  "contraindications",
  "tagline",
  "benefitSummary",
  "bestForSummary",
  "safetyNote",
] as const;

export async function updateTechniqueField(techniqueId: string, field: string, value: string) {
  await requireAdmin();

  if (!EDITABLE_TEXT_FIELDS.includes(field as (typeof EDITABLE_TEXT_FIELDS)[number])) {
    throw new Error(`Field ${field} is not editable`);
  }

  const technique = await prisma.technique.update({
    where: { id: techniqueId },
    data: { [field]: value },
  });

  revalidatePath(`/techniques/${technique.slug}`);
  revalidatePath(`/techniques/${technique.slug}/edit`);
}

export async function updateTriggerExamples(techniqueId: string, value: string[]) {
  await requireAdmin();

  const triggerExamples = value.map((line) => line.trim()).filter(Boolean);

  const technique = await prisma.technique.update({
    where: { id: techniqueId },
    data: { triggerExamples },
  });

  revalidatePath(`/techniques/${technique.slug}`);
  revalidatePath(`/techniques/${technique.slug}/edit`);
}
