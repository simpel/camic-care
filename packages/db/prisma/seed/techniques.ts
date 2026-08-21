import { prisma } from "../../src/index";
import type { TechniqueSeed } from "./types";
import {
  SEED_CUE_REVIEWED_AT,
  SEED_CUE_REVIEWED_BY,
  SEED_OWNED_CUE_ORIGINS,
  resolveCues,
} from "./technique-cues";
import { CognitiveRestructuringTechnique } from "./techniques/cognitive-restructuring";
import { BehavioralActivationTechnique } from "./techniques/behavioral-activation";
import { GradedExposureHierarchyTechnique } from "./techniques/graded-exposure-hierarchy";
import { ExposureAndResponsePreventionTechnique } from "./techniques/exposure-and-response-prevention";
import { AbcModelDisputingTechnique } from "./techniques/abc-model-disputing";
import { ProgressiveMuscleRelaxationTechnique } from "./techniques/progressive-muscle-relaxation";
import { DiaphragmaticBreathingTechnique } from "./techniques/diaphragmatic-breathing";
import { Grounding54321Technique } from "./techniques/5-4-3-2-1-grounding";
import { EmdrResourceInstallationTechnique } from "./techniques/emdr-resource-installation";
import { CognitiveProcessingTherapyWorksheetTechnique } from "./techniques/cognitive-processing-therapy-worksheet";
import { WrittenExposureTherapyTechnique } from "./techniques/written-exposure-therapy";
import { StoppSkillTechnique } from "./techniques/stopp-skill";
import { CognitiveDefusionTechnique } from "./techniques/cognitive-defusion";
import { TippSkillTechnique } from "./techniques/tipp-skill";
import { RadicalAcceptanceTechnique } from "./techniques/radical-acceptance";
import { OppositeActionTechnique } from "./techniques/opposite-action";
import { DearManTechnique } from "./techniques/dear-man";
import { WiseMindTechnique } from "./techniques/wise-mind";
import { ValuesClarificationTechnique } from "./techniques/values-clarification";
import { CommittedActionTechnique } from "./techniques/committed-action";
import { WillingnessAcceptanceTechnique } from "./techniques/willingness-acceptance";
import { DecisionalBalanceChangeTalkTechnique } from "./techniques/decisional-balance-change-talk";
import { MiracleQuestionScalingTechnique } from "./techniques/miracle-question-scaling";
import { SelfCompassionBreakTechnique } from "./techniques/self-compassion-break";
import { PartsDialogueSelfLeadershipTechnique } from "./techniques/parts-dialogue-self-leadership";
import { CbtiSleepResetTechnique } from "./techniques/cbt-i-sleep-reset";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const TECHNIQUES: TechniqueSeed[] = [
  CognitiveRestructuringTechnique,
  BehavioralActivationTechnique,
  GradedExposureHierarchyTechnique,
  ExposureAndResponsePreventionTechnique,
  AbcModelDisputingTechnique,
  ProgressiveMuscleRelaxationTechnique,
  DiaphragmaticBreathingTechnique,
  Grounding54321Technique,
  EmdrResourceInstallationTechnique,
  CognitiveProcessingTherapyWorksheetTechnique,
  WrittenExposureTherapyTechnique,
  StoppSkillTechnique,
  CognitiveDefusionTechnique,
  TippSkillTechnique,
  RadicalAcceptanceTechnique,
  OppositeActionTechnique,
  DearManTechnique,
  WiseMindTechnique,
  ValuesClarificationTechnique,
  CommittedActionTechnique,
  WillingnessAcceptanceTechnique,
  DecisionalBalanceChangeTalkTechnique,
  MiracleQuestionScalingTechnique,
  SelfCompassionBreakTechnique,
  PartsDialogueSelfLeadershipTechnique,
  CbtiSleepResetTechnique,
];

export async function seedTechniques() {
  // slug -> the row's *actual* id, collected as we go.
  //
  // Not reconstructible as `technique-${slug}`. The upsert below sets that
  // deterministic id on `create` only and never rewrites an existing row's id,
  // so a technique that predates that convention — or any database cloned from
  // production, which is exactly what every preview Neon branch is — keeps
  // whatever id it already had. Building a foreign key from the slug worked on
  // a fresh database and violated `technique_relation_fromId_fkey` on a cloned
  // one.
  const idBySlug = new Map<string, string>();

  for (const technique of TECHNIQUES) {
    const slug = slugify(technique.name);

    const school = await prisma.school.findUniqueOrThrow({
      where: { name: technique.school },
    });
    const area = await prisma.area.findUniqueOrThrow({
      where: { name: technique.area },
    });

    // Everything the seed owns, shared by both upsert branches. `usageCount` is
    // deliberately absent: it used to be a hand-authored popularity number per
    // seed file (417, 482, …), which meant the homepage ordering was fiction.
    // It's a real counter now, incremented by `getTechnique` and set from
    // genuine `TechniqueUsage` rows by `seedTechniqueUsage` — so writing it
    // here would clobber real traffic on every reseed.
    const content = {
      slug,
      description: technique.description,
      prompt: technique.prompt,
      evidenceSource: technique.evidenceSource,
      indications: technique.indications,
      contraindications: technique.contraindications,
      tagline: technique.tagline,
      benefitSummary: technique.benefitSummary,
      bestForSummary: technique.bestForSummary,
      safetyNote: technique.safetyNote,
      differentiator: technique.differentiator,
      icon: technique.icon,
      completionCriteria: technique.completionCriteria,
      intensityMin: technique.intensity.min,
      intensityMax: technique.intensity.max,
      durationMinutesMin: technique.durationMinutes.min,
      durationMinutesMax: technique.durationMinutes.max,
      modality: technique.modality,
      effort: technique.effort,
      proactiveTier: technique.proactiveTier,
      requires: technique.requires ?? [],
      imagePrompt: technique.imagePrompt,
      schoolId: school.id,
      areaId: area.id,
    };

    const record = await prisma.technique.upsert({
      where: { name: technique.name },
      update: content,
      create: {
        // Deterministic, not the default cuid(): /admin/content/technique/[id]
        // routes and links by id now, and a generated hero image is keyed by
        // slug (see technique-images.ts) rather than id, but a fixed id
        // still means a fresh reseed on an empty database reproduces the
        // same admin URLs instead of shuffling them. Only set on `create`;
        // an existing row's id is never rewritten (`techniqueVariable`,
        // `techniqueCue`, `chatThread`, and `sessionInvite` all carry a real
        // FK to it).
        id: `technique-${slug}`,
        name: technique.name,
        ...content,
      },
    });

    await prisma.techniqueVariable.deleteMany({
      where: { techniqueId: record.id },
    });
    await prisma.techniqueVariable.createMany({
      data: technique.variables.map((variable, index) => ({
        techniqueId: record.id,
        name: variable.name,
        label: variable.label,
        type: variable.type,
        description: variable.description,
        placeholder: variable.placeholder,
        required: variable.required ?? true,
        options: variable.options ?? [],
        order: index,
      })),
    });

    // Cues are upserted on a deterministic id rather than deleted and
    // recreated the way variables are, because a cue row carries an embedding
    // that costs a Gateway call to rebuild. Delete-and-recreate would drop all
    // ~350 vectors on every seed run and leave search dead until someone
    // re-embedded. Unchanged text keeps its row, and therefore its vector.
    const cues = resolveCues(technique, slug);
    for (const cue of cues) {
      await prisma.techniqueCue.upsert({
        where: { id: cue.id },
        update: {
          kind: cue.kind,
          text: cue.text,
          weight: cue.weight,
          origin: cue.origin,
          reviewedAt: SEED_CUE_REVIEWED_AT,
          reviewedBy: SEED_CUE_REVIEWED_BY,
        },
        create: {
          id: cue.id,
          techniqueId: record.id,
          kind: cue.kind,
          text: cue.text,
          weight: cue.weight,
          origin: cue.origin,
          // Seeded cues are reviewed by construction — they were read before
          // being committed. Only unreviewed `llm_drafted` rows are held out of
          // live search, so this is what makes them count immediately.
          reviewedAt: SEED_CUE_REVIEWED_AT,
          reviewedBy: SEED_CUE_REVIEWED_BY,
        },
      });
    }

    // Clean up cues this technique no longer seeds — a reworded or deleted one.
    // Scoped to seed-owned origins so a cue an admin added through /admin/cues
    // in response to a real miss survives a reseed.
    await prisma.techniqueCue.deleteMany({
      where: {
        techniqueId: record.id,
        origin: { in: [...SEED_OWNED_CUE_ORIGINS] },
        id: { notIn: cues.map((cue) => cue.id) },
      },
    });

    idBySlug.set(slug, record.id);
  }

  // Relations need a second pass: an edge can point at a technique that appears
  // later in TECHNIQUES, so every row has to exist before any edge is written.
  for (const technique of TECHNIQUES) {
    const fromId = idBySlug.get(slugify(technique.name));
    // Unreachable — the first pass upserted every entry in TECHNIQUES — but the
    // map lookup is optional-typed and silently skipping would hide a real
    // problem rather than surface it.
    if (!fromId) throw new Error(`No seeded technique id for "${technique.name}"`);

    const relations = technique.relations ?? [];

    await prisma.techniqueRelation.deleteMany({ where: { fromId } });
    if (relations.length === 0) continue;

    for (const relation of relations) {
      // Throwing, not a silent skip: a relation pointing at a slug that doesn't
      // exist is a typo in a seed file, and failing the seed is how it gets
      // noticed.
      const toId = idBySlug.get(relation.to);
      if (!toId) {
        throw new Error(
          `Technique "${technique.name}" declares a relation to unknown slug "${relation.to}"`,
        );
      }
      await prisma.techniqueRelation.create({
        data: { fromId, toId, kind: relation.kind, note: relation.note },
      });
    }
  }
}
