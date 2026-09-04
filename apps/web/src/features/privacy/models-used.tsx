import { ALL_FEATURES, getModel, type Feature } from "@repo/ai";

/**
 * Human-readable label per Feature, matching the phrasing used in
 * lib/pricing.ts's feature list so the two stay recognizable as describing
 * the same features.
 */
const FEATURE_LABELS: Record<Feature, string> = {
	chat: "In-app AI chat",
	insight_themes: "AI insights: themes & emotional trajectory",
	insight_effectiveness: "AI insights: technique effectiveness",
	insight_patterns: "AI insights: patterns, triggers & goals",
	report: "Weekly & monthly email progress reports",
	summary: "Summaries of your in-app chat conversations",
	session_invite: "Pattern-triggered session-invite emails",
	session_title: "Naming your practice sessions",
	checkin_tags: "Your personal check-in tag suggestions",
	opening_greeting: "Your homepage greeting's check-in activity line",
	formulation: "The summary of what you shared about yourself",
	intake_extraction: "Post-session intake re-evaluation",
	topic_shift: "Detecting when you've moved on to a new topic in chat",
	intervention_veto: "Checking whether offering a particular technique is right for the moment",
	session_topic_brief: "Carrying what you're working on into a practice session",
	// Never rendered (see PUBLIC_FEATURES below) — still required so this
	// stays a total map over Feature.
	technique_cue_draft: "Drafting technique catalogue search cues (content authoring)",
	chat_eval: "Internal chat-guardrails eval harness",
};

/**
 * `ALL_FEATURES` minus the two features that never see a real user's own data,
 * which is the only thing this page exists to disclose:
 *
 * - `chat_eval` is the model the eval harness (evals/) runs scripted, synthetic
 *   transcripts through, on a disposable test account.
 * - `technique_cue_draft` is a one-off content-authoring script
 *   (packages/ai/scripts/draft-cues.ts) whose entire input is the technique
 *   catalogue's own published copy.
 *
 * See their doc comments in packages/ai/src/models.ts.
 */
const NON_USER_FACING_FEATURES: Feature[] = ["chat_eval", "technique_cue_draft"];

const PUBLIC_FEATURES: Feature[] = (ALL_FEATURES as Feature[]).filter(
	(feature) => !NON_USER_FACING_FEATURES.includes(feature),
);

/**
 * Renders whichever models are actually configured for each paid AI
 * feature right now — reads live from @repo/ai's getModel(), which resolves
 * each feature's admin-configured `ModelPreset` (`/admin/models`, falling
 * back to the default preset for an unassigned feature). This is the only
 * place on /privacy that names a model/provider, specifically so changing a
 * preset assignment keeps this page accurate without a matching content
 * edit. Grouped by resolved model id, not by preset — margin/pricing is
 * irrelevant to "which company's model sees your data".
 */
export async function ModelsUsed() {
	const byModel = new Map<string, string[]>();
	for (const feature of PUBLIC_FEATURES) {
		const { modelId } = await getModel(feature);
		byModel.set(modelId, [...(byModel.get(modelId) ?? []), FEATURE_LABELS[feature]]);
	}

	// Unstyled on purpose: this renders inside /privacy's `prose` wrapper
	// (app/privacy/layout.tsx), so the list, markers and inline code all pick
	// up the same typography as the surrounding MDX. The classes that used to
	// be here were a copy of mdx-components.tsx's `ul`/`li`/`code` mappings and
	// drifted from them.
	return (
		<ul>
			{[...byModel.entries()].map(([model, labels]) => (
				<li key={model}>
					<code>{model}</code> : {labels.join(", ")}
				</li>
			))}
		</ul>
	);
}
