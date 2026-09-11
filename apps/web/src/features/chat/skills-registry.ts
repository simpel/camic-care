export type TechniqueSkill = {
	slug: string;
	name: string;
	command: string;
	aliases: string[];
	school: string;
	description: string;
	tagline: string;
	defaultImage: string;
	durationEstimate?: string;
};

export type UtilityCommand = {
	command: string;
	name: string;
	description: string;
	aliases: string[];
	action: "checkin" | "goals" | "insights" | "reports" | "sessions";
};

export const TECHNIQUE_SKILLS: TechniqueSkill[] = [
	{
		slug: "cognitive-restructuring",
		name: "Cognitive Restructuring",
		command: "thought-record",
		aliases: ["cbt", "thought-record", "cognitive-restructuring", "reframe"],
		school: "CBT",
		tagline: "Catch, check, and reframe unhelpful automated thoughts.",
		description: "Identify cognitive distortions, test automatic assumptions against evidence, and build balanced alternative perspectives.",
		defaultImage: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "behavioral-activation",
		name: "Behavioral Activation",
		command: "behavioral-activation",
		aliases: ["ba", "activation", "activity-scheduling"],
		school: "CBT",
		tagline: "Break avoidance loops with energizing activities.",
		description: "Plan and track mood-lifting daily activities balanced between mastery and pleasure to overcome lethargy and depression.",
		defaultImage: "https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-20 min",
	},
	{
		slug: "graded-exposure-hierarchy",
		name: "Graded Exposure Hierarchy",
		command: "exposure",
		aliases: ["exposure-ladder", "graded-exposure", "exposure-hierarchy"],
		school: "CBT",
		tagline: "Step-by-step ladder to conquer specific anxieties.",
		description: "Systematically rank and confront feared situations from mild to challenging with guided habituation.",
		defaultImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "15-25 min",
	},
	{
		slug: "exposure-and-response-prevention",
		name: "Exposure & Response Prevention",
		command: "erp",
		aliases: ["erp", "ocd-exposure", "exposure-and-response-prevention"],
		school: "CBT",
		tagline: "Confront intrusive obsessions without compulsions.",
		description: "Tolerate distress triggered by obsessions while consciously blocking compulsive rituals.",
		defaultImage: "https://images.unsplash.com/photo-1519834785169-98be25ec3f84?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "15-30 min",
	},
	{
		slug: "abc-model-disputing",
		name: "ABC Model & Disputing",
		command: "abc",
		aliases: ["abc-model", "rebt", "disputing"],
		school: "REBT",
		tagline: "Uncover and dispute irrational core beliefs.",
		description: "Examine activating events, irrational demands ('musts/shoulds'), emotional consequences, and dispute them logically.",
		defaultImage: "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "progressive-muscle-relaxation",
		name: "Progressive Muscle Relaxation",
		command: "pmr",
		aliases: ["pmr", "muscle-relaxation", "progressive-relaxation"],
		school: "Somatic",
		tagline: "Systematic physical relaxation from head to toe.",
		description: "Tense and consciously release individual muscle groups to dissolve somatic stress and physical anxiety.",
		defaultImage: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "diaphragmatic-breathing",
		name: "Diaphragmatic Breathing",
		command: "breathing",
		aliases: ["breath", "box-breathing", "deep-breathing", "belly-breathing"],
		school: "Somatic",
		tagline: "Reset nervous arousal with slow diaphragmatic rhythm.",
		description: "Engage the vagus nerve and soothe fight-or-flight through paced belly breathing exercises.",
		defaultImage: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "5-10 min",
	},
	{
		slug: "5-4-3-2-1-grounding",
		name: "5-4-3-2-1 Grounding",
		command: "grounding",
		aliases: ["ground", "54321", "sensory-grounding", "5-4-3-2-1-grounding"],
		school: "Mindfulness",
		tagline: "Anchor in your five physical senses right now.",
		description: "De-escalate panic, flashbacks, or spiraling thoughts by naming sights, touches, sounds, scents, and tastes.",
		defaultImage: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "5 min",
	},
	{
		slug: "emdr-resource-installation",
		name: "EMDR Resource Installation",
		command: "emdr",
		aliases: ["resource-installation", "safe-place", "emdr-safe-state"],
		school: "EMDR",
		tagline: "Anchor a calm, secure internal sanctuary.",
		description: "Establish and deepen a sensory-rich safe place with bilateral stabilization for grounding in distress.",
		defaultImage: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "cognitive-processing-therapy-worksheet",
		name: "CPT Stuck Point Worksheet",
		command: "cpt",
		aliases: ["stuck-point", "trauma-beliefs", "cpt-worksheet"],
		school: "CPT",
		tagline: "Examine and challenge trauma-related stuck points.",
		description: "Identify rigid beliefs about safety, trust, power, esteem, and intimacy that keep trauma feelings alive.",
		defaultImage: "https://images.unsplash.com/photo-1499209974431-9dddcece7f88?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "15-20 min",
	},
	{
		slug: "written-exposure-therapy",
		name: "Written Exposure Therapy",
		command: "written-exposure",
		aliases: ["wet", "trauma-writing", "expressive-writing"],
		school: "Exposure",
		tagline: "Brief structured therapeutic writing protocol.",
		description: "Write through painful experiences in safe, timed intervals to process intrusive thoughts and emotional distress.",
		defaultImage: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "15-20 min",
	},
	{
		slug: "stopp-skill",
		name: "STOPP Skill",
		command: "stopp",
		aliases: ["stopp-skill", "pause", "stop"],
		school: "CBT",
		tagline: "Stop, Take a breath, Observe, Pull back, Practice.",
		description: "A fast, 5-step CBT emergency brake for intense emotional triggers and impulsive reactions.",
		defaultImage: "https://images.unsplash.com/photo-1517849845537-4d257902454a?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "5 min",
	},
	{
		slug: "cognitive-defusion",
		name: "Cognitive Defusion",
		command: "defusion",
		aliases: ["defuse", "unhook", "leaves-on-stream"],
		school: "ACT",
		tagline: "Unhook from sticky thoughts and mental stories.",
		description: "Notice thoughts as passing mental occurrences rather than literal truths commanding your behavior.",
		defaultImage: "https://images.unsplash.com/photo-1490730141103-6cac27aaab94?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "5-10 min",
	},
	{
		slug: "tipp-skill",
		name: "TIPP Crisis Survival",
		command: "tipp",
		aliases: ["tipp-skill", "crisis-survival", "cold-water"],
		school: "DBT",
		tagline: "Rapid emergency distress tolerance.",
		description: "Harness Temperature, Intense exercise, Paced breathing, and Paired muscle relaxation to halt emotional crises.",
		defaultImage: "https://images.unsplash.com/photo-1437622368342-7a3d73a34c8f?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "5 min",
	},
	{
		slug: "radical-acceptance",
		name: "Radical Acceptance",
		command: "radical-acceptance",
		aliases: ["acceptance", "turning-the-mind"],
		school: "DBT",
		tagline: "Accept reality as it is without fighting what you cannot change.",
		description: "Stop turning painful situations into ongoing suffering by fully acknowledging facts as they currently exist.",
		defaultImage: "https://images.unsplash.com/photo-1518241353330-0f7941c2d9b5?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "opposite-action",
		name: "Opposite Action",
		command: "opposite-action",
		aliases: ["action-flip", "emotion-regulation-action"],
		school: "DBT",
		tagline: "Act opposite to unhelpful emotional impulses.",
		description: "Change unjustified feelings (fear, anger, shame, sadness) by taking intentional physical actions that contradict them.",
		defaultImage: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10 min",
	},
	{
		slug: "dear-man",
		name: "DEAR MAN Assertiveness",
		command: "dear-man",
		aliases: ["assertiveness", "interpersonal-effectiveness", "boundary"],
		school: "DBT",
		tagline: "Communicate boundaries and request what you need.",
		description: "Describe, Express, Assert, Reinforce, Mindful, Appear confident, Negotiate — the gold standard assertiveness script.",
		defaultImage: "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "wise-mind",
		name: "Wise Mind Integration",
		command: "wise-mind",
		aliases: ["inner-wisdom", "mindful-center", "reasonable-emotion-mind"],
		school: "DBT",
		tagline: "Harmonize emotional intuition and logical reason.",
		description: "Bridge Reason Mind and Emotion Mind into the centered clarity of Wise Mind.",
		defaultImage: "https://images.unsplash.com/photo-1499209974431-9dddcece7f88?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10 min",
	},
	{
		slug: "values-clarification",
		name: "Values Clarification",
		command: "values",
		aliases: ["values-clarification", "core-values", "what-matters"],
		school: "ACT",
		tagline: "Discover what truly matters to you.",
		description: "Clarify deeply held personal values across relationships, work, personal growth, and well-being.",
		defaultImage: "https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "committed-action",
		name: "Committed Action",
		command: "committed-action",
		aliases: ["goals-values", "action-plan", "committed-steps"],
		school: "ACT",
		tagline: "Turn meaningful values into doable daily steps.",
		description: "Design and commit to concrete behavioral steps aligned with your values even when uncomfortable feelings arise.",
		defaultImage: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "willingness-acceptance",
		name: "Willingness & Expansion",
		command: "willingness",
		aliases: ["expansion", "open-to-experience", "make-room"],
		school: "ACT",
		tagline: "Make room for difficult feelings without resistance.",
		description: "Practice physical softening and opening around uncomfortable internal sensations instead of tensing against them.",
		defaultImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10 min",
	},
	{
		slug: "decisional-balance-change-talk",
		name: "Decisional Balance",
		command: "decisional-balance",
		aliases: ["pros-cons", "change-talk", "motivational-balance", "ambivalence"],
		school: "MI",
		tagline: "Resolve ambivalence about difficult personal changes.",
		description: "Explore the real benefits and costs of continuing as you are versus embarking on change.",
		defaultImage: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "15 min",
	},
	{
		slug: "miracle-question-scaling",
		name: "Miracle Question & Scaling",
		command: "miracle-question",
		aliases: ["scaling", "solution-focus", "sfbt-miracle"],
		school: "SFBT",
		tagline: "Envision your ideal future and small doable steps.",
		description: "Clarify a concrete vision of a better tomorrow and scale small 1-point moves toward it.",
		defaultImage: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
	{
		slug: "self-compassion-break",
		name: "Self-Compassion Break",
		command: "self-compassion",
		aliases: ["compassion", "kindness", "neff-compassion"],
		school: "CFT",
		tagline: "Kindness, common humanity, and mindful soothing.",
		description: "Meet personal pain with warmth, acknowledging suffering as part of human experience rather than a personal failing.",
		defaultImage: "https://images.unsplash.com/photo-1518241353330-0f7941c2d9b5?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "5-10 min",
	},
	{
		slug: "parts-dialogue-self-leadership",
		name: "Parts Dialogue & Self-Leadership",
		command: "parts-dialogue",
		aliases: ["ifs", "parts-work", "self-leadership", "inner-critic"],
		school: "IFS",
		tagline: "Befriend inner protectors with curious Self energy.",
		description: "Dialogue with protective, critical, or vulnerable inner parts with compassion and non-judgmental curiosity.",
		defaultImage: "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "15-20 min",
	},
	{
		slug: "cbt-i-sleep-reset",
		name: "CBT-I Sleep Reset",
		command: "cbti",
		aliases: ["sleep", "insomnia", "sleep-restriction", "stimulus-control"],
		school: "CBT-I",
		tagline: "Reset your circadian rhythm and sleep drive.",
		description: "Evidence-based stimulus control, bedtime wind-down rules, and sleep scheduling for chronic insomnia.",
		defaultImage: "https://images.unsplash.com/photo-1511295742362-92c96b124e52?w=600&auto=format&fit=crop&q=80",
		durationEstimate: "10-15 min",
	},
];

export const UTILITY_COMMANDS: UtilityCommand[] = [
	{
		command: "checkin",
		name: "Mood Check-in",
		description: "Take a 1-10 reading on your current mood and emotional state.",
		aliases: ["checkin", "mood", "rate"],
		action: "checkin",
	},
	{
		command: "goals",
		name: "My Goals",
		description: "Review or update your active therapeutic goals.",
		aliases: ["goals", "targets", "my-goals"],
		action: "goals",
	},
	{
		command: "insights",
		name: "Personal Insights",
		description: "View patterns, breakthroughs, and reflections captured across your conversations.",
		aliases: ["insights", "patterns", "breakthroughs"],
		action: "insights",
	},
	{
		command: "reports",
		name: "Progress Reports",
		description: "Review progress summaries and historical check-in trends.",
		aliases: ["reports", "summary", "progress"],
		action: "reports",
	},
	{
		command: "sessions",
		name: "Past Sessions",
		description: "Review past session history, topics discussed, and techniques practiced.",
		aliases: ["sessions", "history", "past-sessions"],
		action: "sessions",
	},
];

const SKILL_MAP = new Map<string, TechniqueSkill>();
for (const skill of TECHNIQUE_SKILLS) {
	SKILL_MAP.set(skill.slug.toLowerCase(), skill);
	SKILL_MAP.set(skill.command.toLowerCase(), skill);
	for (const alias of skill.aliases) {
		SKILL_MAP.set(alias.toLowerCase(), skill);
	}
}

export function findSkill(query: string): TechniqueSkill | null {
	const cleaned = query.trim().toLowerCase().replace(/^\//, "");
	return SKILL_MAP.get(cleaned) ?? null;
}

export function searchSkills(query: string): TechniqueSkill[] {
	const cleaned = query.trim().toLowerCase().replace(/^\//, "");
	if (!cleaned) return TECHNIQUE_SKILLS;
	return TECHNIQUE_SKILLS.filter(
		(skill) =>
			skill.command.includes(cleaned) ||
			skill.slug.includes(cleaned) ||
			skill.name.toLowerCase().includes(cleaned) ||
			skill.school.toLowerCase().includes(cleaned) ||
			skill.aliases.some((a) => a.toLowerCase().includes(cleaned))
	);
}
