import { prisma } from "../../src/index";
import type { TechniqueSeed } from "./types";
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
  for (const technique of TECHNIQUES) {
    const school = await prisma.school.findUniqueOrThrow({
      where: { name: technique.school },
    });
    const area = await prisma.area.findUniqueOrThrow({
      where: { name: technique.area },
    });

    const imagePrompts = { imagePrompt: technique.imagePrompt };

    const record = await prisma.technique.upsert({
      where: { name: technique.name },
      update: {
        slug: slugify(technique.name),
        description: technique.description,
        prompt: technique.prompt,
        evidenceSource: technique.evidenceSource,
        indications: technique.indications,
        contraindications: technique.contraindications,
        triggerExamples: technique.triggerExamples,
        tagline: technique.tagline,
        benefitSummary: technique.benefitSummary,
        bestForSummary: technique.bestForSummary,
        safetyNote: technique.safetyNote,
        icon: technique.icon,
        usageCount: technique.usageCount,
        completionCriteria: technique.completionCriteria,
        schoolId: school.id,
        areaId: area.id,
        ...imagePrompts,
      },
      create: {
        // Deterministic, not the default cuid(): /admin/content/technique/[id]
        // routes and links by id now, and a generated hero image is keyed by
        // slug (see technique-images.ts) rather than id, but a fixed id
        // still means a fresh reseed on an empty database reproduces the
        // same admin URLs instead of shuffling them. Only set on `create`;
        // an existing row's id is never rewritten (`techniqueVariable`,
        // `chatThread`, and `sessionInvite` all carry a real FK to it).
        id: `technique-${slugify(technique.name)}`,
        name: technique.name,
        slug: slugify(technique.name),
        description: technique.description,
        prompt: technique.prompt,
        evidenceSource: technique.evidenceSource,
        indications: technique.indications,
        contraindications: technique.contraindications,
        triggerExamples: technique.triggerExamples,
        tagline: technique.tagline,
        benefitSummary: technique.benefitSummary,
        bestForSummary: technique.bestForSummary,
        safetyNote: technique.safetyNote,
        icon: technique.icon,
        usageCount: technique.usageCount,
        completionCriteria: technique.completionCriteria,
        schoolId: school.id,
        areaId: area.id,
        ...imagePrompts,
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
  }
}
