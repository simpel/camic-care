import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { ALL_FEATURES, type Feature } from "@repo/ai";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { NewPresetButton } from "@/src/features/admin/models/new-preset-button";
import { SyncModelsButton } from "@/src/features/admin/models/sync-models-button";
import { PresetTable } from "@/src/features/admin/models/preset-table";
import { FeatureAssignmentsTable } from "@/src/features/admin/models/feature-assignments-table";
import type { LanguageModelOption, PresetRow } from "@/src/features/admin/models/types";

export const metadata: Metadata = {
  title: "Admin: Models",
};

/** A model's `lastSeenAt` older than this reads as stale — roughly two
 * missed nightly syncs (issue #165). A sync *failure* also ages this
 * without the model actually being gone, so it's a warning, not a hard
 * exclusion. */
const STALE_AFTER_MS = 48 * 60 * 60 * 1000;

export default async function AdminModelsPage() {
  const now = new Date();

  const [presets, languageModels, assignmentRows] = await Promise.all([
    prisma.modelPreset.findMany({
      include: { gatewayModel: true, _count: { select: { assignments: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.gatewayModel.findMany({
      where: { modelType: "language" },
      orderBy: { name: "asc" },
    }),
    prisma.featureModelAssignment.findMany(),
  ]);

  const presetRows: PresetRow[] = presets.map((preset) => ({
    id: preset.id,
    name: preset.name,
    gatewayModelId: preset.gatewayModelId,
    modelLabel: `${preset.gatewayModel.name} (${preset.gatewayModel.provider})`,
    marginPercent: preset.marginPercent,
    isDefault: preset.isDefault,
    assignmentCount: preset._count.assignments,
    stale: now.getTime() - preset.gatewayModel.lastSeenAt.getTime() > STALE_AFTER_MS,
  }));

  const languageModelOptions: LanguageModelOption[] = languageModels.map((model) => ({
    id: model.id,
    name: model.name,
    provider: model.provider,
    stale: now.getTime() - model.lastSeenAt.getTime() > STALE_AFTER_MS,
  }));

  const defaultPresetId = presetRows.find((p) => p.isDefault)?.id;
  const assignmentByFeature = new Map(assignmentRows.map((row) => [row.feature, row.presetId]));
  const effectiveAssignments = Object.fromEntries(
    ALL_FEATURES.map((feature) => [feature, assignmentByFeature.get(feature) ?? defaultPresetId ?? ""]),
  ) as Record<Feature, string>;

  return (
    <div className="flex flex-col">
      <BreadcrumbPortal>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Home
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href="/admin" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Admin
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">Models</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <div className="flex w-full flex-wrap items-center justify-between gap-4">
            <PageIntro.Title>Models</PageIntro.Title>
            <PageIntro.Actions>
              <SyncModelsButton />
              <NewPresetButton languageModels={languageModelOptions} />
            </PageIntro.Actions>
          </div>
          <PageIntro.Description>
            Presets pair a Gateway model with a credit margin, and every AI feature is pointed at one.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="flex w-full flex-col gap-6">
        <Section>
          <Section.Heading>Presets</Section.Heading>
          <Section.Content>
            <PresetTable presets={presetRows} languageModels={languageModelOptions} />
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>Feature assignments</Section.Heading>
          <Section.Intro>Unassigned features fall back to the default preset.</Section.Intro>
          <Section.Content>
            <FeatureAssignmentsTable features={ALL_FEATURES} presets={presetRows} assignments={effectiveAssignments} />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
