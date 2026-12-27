import dynamic from "next/dynamic";
import type { ComponentType } from "react";

const EXPLAINERS: Record<string, ComponentType> = {
	"5-4-3-2-1-grounding": dynamic(() => import("./5-4-3-2-1-grounding.mdx")),
	"diaphragmatic-breathing": dynamic(() => import("./diaphragmatic-breathing.mdx")),
	"cognitive-restructuring": dynamic(() => import("./cognitive-restructuring.mdx")),
	"cognitive-defusion": dynamic(() => import("./cognitive-defusion.mdx")),
	"tipp-skill": dynamic(() => import("./tipp-skill.mdx")),
	"stopp-skill": dynamic(() => import("./stopp-skill.mdx")),
	"behavioral-activation": dynamic(() => import("./behavioral-activation.mdx")),
	"abc-model-disputing": dynamic(() => import("./abc-model-disputing.mdx")),
	"committed-action": dynamic(() => import("./committed-action.mdx")),
	"dear-man": dynamic(() => import("./dear-man.mdx")),
	"decisional-balance-change-talk": dynamic(() => import("./decisional-balance-change-talk.mdx")),
	"emdr-resource-installation": dynamic(() => import("./emdr-resource-installation.mdx")),
	"exposure-and-response-prevention": dynamic(() => import("./exposure-and-response-prevention.mdx")),
	"graded-exposure-hierarchy": dynamic(() => import("./graded-exposure-hierarchy.mdx")),
	"miracle-question-scaling": dynamic(() => import("./miracle-question-scaling.mdx")),
	"opposite-action": dynamic(() => import("./opposite-action.mdx")),
	"parts-dialogue-self-leadership": dynamic(() => import("./parts-dialogue-self-leadership.mdx")),
	"progressive-muscle-relaxation": dynamic(() => import("./progressive-muscle-relaxation.mdx")),
	"radical-acceptance": dynamic(() => import("./radical-acceptance.mdx")),
	"self-compassion-break": dynamic(() => import("./self-compassion-break.mdx")),
	"values-clarification": dynamic(() => import("./values-clarification.mdx")),
	"willingness-acceptance": dynamic(() => import("./willingness-acceptance.mdx")),
	"wise-mind": dynamic(() => import("./wise-mind.mdx")),
	"written-exposure-therapy": dynamic(() => import("./written-exposure-therapy.mdx")),
	"cognitive-processing-therapy-worksheet": dynamic(() => import("./cognitive-processing-therapy-worksheet.mdx")),
};

export function getTechniqueExplainer(slug: string): ComponentType | null {
	return EXPLAINERS[slug] ?? null;
}
