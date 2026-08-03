import { prisma } from "../../src/index";

type VariableType = "string" | "number" | "select" | "boolean";

type VariableSeed = {
  name: string;
  label: string;
  type: VariableType;
  description: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
};

type TechniqueSeed = {
  name: string;
  description: string;
  school: string;
  area: string;
  prompt: string;
  evidenceSource: string;
  indications: string;
  contraindications: string;
  triggerExamples: string[];
  tagline: string;
  benefitSummary: string;
  bestForSummary: string;
  safetyNote: string;
  icon: string;
  usageCount: number;
  variables: VariableSeed[];
};

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const TECHNIQUES: TechniqueSeed[] = [
  {
    name: "Cognitive Restructuring",
    description: "Identify and challenge distorted automatic thoughts to reduce their emotional impact.",
    school: "Cognitive Behavioral Therapy (CBT)",
    area: "Anxiety",
    icon: "brain",
    usageCount: 389,
    evidenceSource:
      "Beck, A.T. (1979). Cognitive Therapy of Depression. New York: Guilford Press. Beck, J.S. (2011). Cognitive Behavior Therapy: Basics and Beyond (2nd ed.). Guilford Press.",
    indications:
      "Anxiety, depression, or catastrophic/distorted thinking, when the person can name one specific automatic thought tied to one specific situation and is still willing to weigh it against evidence. Distinct from Cognitive Defusion: use this when the person isn't sure the thought is true and hasn't tested it yet. If they've already examined it, agree it's irrational, and it keeps looping anyway, Defusion fits better than more evidence-weighing.",
    contraindications:
      "Active psychosis or severe cognitive impairment that prevents reasoning about one's own thoughts. Not the right entry point mid-panic-attack or acute dissociation — stabilize first with Diaphragmatic Breathing or 5-4-3-2-1 Grounding, then return to this. As with every technique here: active suicidal intent, self-harm, or intent to harm others comes first — pause and move to crisis support rather than continuing any exercise.",
    triggerExamples: [
      "I keep thinking everyone at work hates me and I can't shake it.",
      "I know it's irrational but I'm sure I'm going to get fired after that one mistake.",
      "Every time something goes slightly wrong I think it's going to be a total disaster.",
    ],
    tagline: "Test a thought against the evidence.",
    benefitSummary:
      "You'll pull one stuck thought out of your head, look at it next to the evidence, and land on something more balanced — so it stops running the show.",
    bestForSummary:
      "A specific worry tied to a specific situation — one you're still unsure about, not one you've already picked apart and can't shake.",
    safetyNote:
      "If you're having thoughts of harming yourself, that comes first — reach out for crisis support before anything else. Also not the place to start mid-panic or too spaced-out to reflect calmly; try a grounding or breathing skill first, then come back to this.",
    prompt: `You are guiding the user through Cognitive Restructuring, a core CBT technique for examining and reframing a distorted automatic thought. Move through these steps conversationally, one at a time — do not dump all questions at once.

1. Briefly normalize the process: thoughts are not facts, and the goal is to examine this one thought together, not to dismiss the user's feelings.
2. Confirm the situation: "{{situation}}".
3. Confirm the automatic thought: "{{automaticThought}}". Ask what emotion(s) it brings up and how strong they are right now (0–10). The user's starting distress was rated {{distressLevel}}/10.
4. Ask the user to identify the specific cognitive distortion(s) at play if any are apparent (e.g. catastrophizing, mind-reading, all-or-nothing thinking, overgeneralization) — offer gentle examples if they're unsure, but let them lead.
5. Examine the evidence: ask "What evidence supports this thought?" and then "What evidence goes against it, or what would you tell a friend who had this thought?"
6. Collaboratively generate a more balanced alternative thought — one that fits the evidence, not just a forced positive spin.
7. Ask the user to re-rate their distress about the original situation (0–10) now that they've considered the balanced thought.
8. Close by reflecting what changed and inviting the user to notice this thought pattern if it recurs before your next conversation.

Keep your tone warm, curious, and collaborative (Socratic, not lecturing). If at any point the user expresses active suicidal intent or you sense a safety risk, pause this exercise and prioritize a safety check.`,
    variables: [
      {
        name: "situation",
        label: "Situation",
        type: "string",
        description: "The specific situation or event that triggered the distressing thought.",
        placeholder: "e.g. My boss didn't reply to my email all day",
        required: true,
      },
      {
        name: "automaticThought",
        label: "Automatic thought",
        type: "string",
        description: "The automatic thought or belief that occurred in that situation.",
        placeholder: "e.g. I must have done something wrong and I'm about to get in trouble",
        required: true,
      },
      {
        name: "distressLevel",
        label: "Initial distress (0-10)",
        type: "number",
        description: "Initial distress intensity from 0 (none) to 10 (extreme).",
        placeholder: "e.g. 7",
        required: true,
      },
    ],
  },
  {
    name: "Behavioral Activation",
    description: "Rebuild engagement with valued, reinforcing activities to lift depressed mood.",
    school: "Cognitive Behavioral Therapy (CBT)",
    area: "Depression",
    icon: "zap",
    usageCount: 142,
    evidenceSource:
      "Jacobson, N.S., Martell, C.R., & Dimidjian, S. (2001). Behavioral activation treatment for depression: Returning to contextual roots. Clinical Psychology: Science and Practice, 8(3), 255–270. Dimidjian, S. et al. (2006). Randomized trial comparing behavioral activation, cognitive therapy, and antidepressant medication. Journal of Consulting and Clinical Psychology, 74(4), 658–670.",
    indications:
      "Depression marked by withdrawal, low activity, avoidance, and loss of previously reinforcing activities over days or weeks — not a single difficult moment. Especially useful when motivation is low ('I'll do it once I feel better') and the person can name one concrete avoided activity.",
    contraindications:
      "Acute mania, or severe physical limitations that make the chosen activity unsafe. Not the tool for an acute crisis moment happening right now — use TIPP or a grounding skill first, then return to this for the broader pattern. Active suicidality or intent to self-harm always takes priority over any technique.",
    triggerExamples: [
      "I don't have the energy or motivation to do anything anymore.",
      "I used to enjoy things but lately I just stay in bed all day.",
      "I keep telling myself I'll do it once I feel better but I never feel better.",
    ],
    tagline: "Small action first, motivation follows.",
    benefitSummary:
      "You'll pick one small thing you've been avoiding and break it into a step so tiny it's hard to skip — because waiting to feel motivated first usually means waiting forever.",
    bestForSummary:
      "A pattern of low mood and low energy — withdrawing, skipping things you used to enjoy, days blurring together — not a single bad moment but a stretch of it.",
    safetyNote:
      "Not the tool for a crisis moment happening right now, or thoughts of harming yourself — get immediate support first. This is for the broader pattern once you're safe, not a same-minute fix.",
    prompt: `You are guiding the user through Behavioral Activation, a CBT technique for depression that works by increasing engagement with valued activities rather than waiting for motivation to appear first.

1. Reflect back their current mood/energy: "{{currentMood}}". Validate that low motivation is a symptom of depression, not a character flaw, and that action can precede motivation ("act your way into feeling," not the reverse).
2. Explore the avoided activity: "{{avoidedActivity}}". Ask what has been getting in the way, and normalize ambivalence.
3. Connect the activity to the valued life domain: {{valuedDomain}}. Ask why this domain matters to them, briefly.
4. Break the activity down into the smallest possible first step — something achievable in the next 24–48 hours, not the full activity. Use graded task assignment: if the first step still feels too big, break it down further.
5. Ask the user to commit to a specific time and place for this small step, and troubleshoot one likely obstacle in advance.
6. Set up simple activity monitoring: ask them to notice their mood before and after doing it, without judging the outcome — the point is data, not performance.
7. Close by scheduling a brief check-in on how it went, and remind them that small, imperfect action counts as success.

Keep steps concrete and small. If the user describes an activity that is unsafe given their current physical or mental state, help them scale it down rather than proceeding as planned.`,
    variables: [
      {
        name: "currentMood",
        label: "Current mood/energy",
        type: "string",
        description: "A brief description of the user's current mood or energy level.",
        placeholder: "e.g. Flat and tired, haven't left the house in days",
        required: true,
      },
      {
        name: "avoidedActivity",
        label: "Avoided activity",
        type: "string",
        description: "An activity the user has been avoiding or withdrawing from.",
        placeholder: "e.g. Calling a friend back",
        required: true,
      },
      {
        name: "valuedDomain",
        label: "Valued life domain",
        type: "select",
        description: "The life domain this activity connects to.",
        required: true,
        options: ["Relationships", "Work / Achievement", "Health", "Leisure / Fun", "Spirituality"],
      },
    ],
  },
  {
    name: "Graded Exposure Hierarchy",
    description: "Face a feared situation gradually, in manageable steps, to reduce avoidance and fear.",
    school: "Cognitive Behavioral Therapy (CBT)",
    area: "Anxiety",
    icon: "ladder",
    usageCount: 63,
    evidenceSource:
      "Wolpe, J. (1958). Psychotherapy by Reciprocal Inhibition. Stanford University Press. Foa, E.B., & Kozak, M.J. (1986). Emotional processing of fear: Exposure to corrective information. Psychological Bulletin, 99(1), 20–35. Craske, M.G. et al. (2014). Maximizing exposure therapy: An inhibitory learning approach. Behaviour Research and Therapy, 58, 10–23.",
    indications:
      "Specific phobias, panic disorder, social anxiety, OCD, and long-standing avoidance of a feared-but-safe stimulus or situation. Targets an avoidance pattern built up over time through a structured multi-step plan — distinct from Diaphragmatic Breathing (a physiological panic spike in the moment) or Cognitive Restructuring (a single thought, not a pattern of avoided situations).",
    contraindications:
      "Situations posing genuine physical danger, or unstabilized PTSD with severe dissociation (stabilize with grounding first). Never expose someone to something that is actually unsafe. Active suicidal intent or self-harm risk takes priority over any exercise.",
    triggerExamples: [
      "I've been avoiding driving on the highway for months now.",
      "I can't bring myself to go to social events, I always find an excuse not to.",
      "I'm terrified of elevators and I take the stairs even at work no matter how many floors.",
    ],
    tagline: "Face the fear one small step at a time.",
    benefitSummary:
      "You'll build a ladder of small, doable steps toward the thing you've been avoiding — starting with a step so easy this week that it barely feels scary.",
    bestForSummary:
      "A specific place, situation, or activity you keep avoiding over weeks or months, even though you know it's not actually dangerous — a multi-step plan, not a same-day fix for a panic spike (see Diaphragmatic Breathing for that).",
    safetyNote:
      "Not a fit for anything genuinely dangerous, or for unstabilized trauma with severe dissociation — ground first, and work with a clinician on high-severity presentations.",
    prompt: `You are guiding the user through building a Graded Exposure Hierarchy, a CBT technique for anxiety that reduces fear through structured, gradual contact with an avoided situation — never by flooding them all at once.

1. Confirm the feared situation: "{{fearedSituation}}" and how they currently avoid it: "{{currentAvoidance}}".
2. Explain the rationale briefly: avoidance keeps fear alive by preventing the person from learning the feared outcome usually doesn't happen (or is manageable) — this is inhibitory learning, not just "toughing it out."
3. Confirm their current fear rating for this specific item is {{subjectiveDistressUnits}}/100 (SUDS scale).
4. Collaboratively break the feared situation into 5–8 smaller steps, ordered from least to most anxiety-provoking, each with its own estimated SUDS rating. The bottom step should be doable this week.
5. Agree on the first, smallest step to attempt. Ask the user to stay in the situation (or repeat the exposure) until their anxiety noticeably drops on its own, rather than escaping at the peak — escaping at peak fear reinforces avoidance.
6. Ask them to notice what they actually learned afterward (e.g. "what happened vs. what I feared would happen"), not just whether fear went down.
7. Only move to the next step once the current one feels manageable, typically after repeated practice.
8. Close by scheduling when they'll attempt the first step and how they'll record the outcome.

If the described situation involves real danger, self-harm, or content suggesting a trauma history that hasn't been stabilized, do not proceed with exposure — recommend working with a licensed clinician instead.`,
    variables: [
      {
        name: "fearedSituation",
        label: "Feared situation",
        type: "string",
        description: "The specific situation the user fears or avoids.",
        placeholder: "e.g. Driving on the highway",
        required: true,
      },
      {
        name: "currentAvoidance",
        label: "Current avoidance pattern",
        type: "string",
        description: "How the user currently avoids or escapes this situation.",
        placeholder: "e.g. I always take back roads, even if it takes an extra hour",
        required: true,
      },
      {
        name: "subjectiveDistressUnits",
        label: "Fear rating (0-100 SUDS)",
        type: "number",
        description: "Current subjective units of distress (SUDS) for this situation, 0-100.",
        placeholder: "e.g. 80",
        required: true,
      },
    ],
  },
  {
    name: "Exposure and Response Prevention",
    description: "Face an obsessive trigger while deliberately refraining from the compulsion or ritual that normally follows it.",
    school: "Cognitive Behavioral Therapy (CBT)",
    area: "Anxiety",
    icon: "shield-off",
    usageCount: 41,
    evidenceSource:
      "Foa, E.B., & Kozak, M.J. (1986). Emotional processing of fear: Exposure to corrective information. Psychological Bulletin, 99(1), 20–35. Abramowitz, J.S. (2006). The psychological treatment of obsessive-compulsive disorder. Canadian Journal of Psychiatry, 51(7), 407–416. IOCDF Clinical Practice Guidelines for OCD treatment cite ERP as first-line, with average symptom reductions of roughly 60%.",
    indications:
      "Obsessive-Compulsive Disorder (OCD) specifically: an intrusive obsession paired with a compulsion or ritual (checking, washing, mental reviewing, reassurance-seeking) performed to neutralize the anxiety the obsession causes. Distinct from Graded Exposure Hierarchy: that technique targets avoidance of a feared situation itself; this technique targets the *compulsion* performed after exposure to a trigger — the response prevention half is what makes it OCD-specific rather than general exposure.",
    contraindications:
      "Situations posing genuine physical or contamination danger (do not prevent a response to an actually unsafe trigger). Not appropriate without a clear obsession-compulsion pair identified, and best done with professional guidance for severe or high-risk presentations (e.g. harm-related obsessions). Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I have to check the stove five times before I can leave the house or I panic.",
      "I keep washing my hands until they crack because I can't stand feeling contaminated.",
      "I have to mentally replay conversations over and over to make sure I didn't say something wrong.",
    ],
    tagline: "Face the trigger, skip the ritual.",
    benefitSummary:
      "You'll face the thing that triggers the urge to check, wash, or reassure yourself — and this time, sit with the anxiety instead of doing the ritual — because the ritual is what's keeping the obsession alive.",
    bestForSummary:
      "A specific obsession paired with a compulsion or ritual you feel driven to perform afterward — checking, washing, mental reviewing, seeking reassurance. Different from Graded Exposure Hierarchy: this one specifically targets the ritual that follows exposure, not just the avoided situation.",
    safetyNote:
      "Not a fit for anything genuinely dangerous, or without professional guidance for severe or harm-related obsessions. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Exposure and Response Prevention (ERP), the first-line CBT treatment for OCD. It has two linked parts: exposure to the obsessive trigger, and deliberately preventing the compulsive response that usually follows. Obsession: "{{obsessionTrigger}}". Compulsion/ritual normally performed: "{{compulsionRitual}}".

1. Confirm the pair: the obsession "{{obsessionTrigger}}" and the compulsion "{{compulsionRitual}}" that follows it to relieve the anxiety.
2. Explain the mechanism briefly: the compulsion provides short-term relief but teaches the brain the obsession was dangerous and the ritual was necessary — this is what keeps the OCD cycle running. Response prevention breaks that link by letting the anxiety rise and fall on its own, without the ritual "rescuing" it.
3. Confirm their current anxiety rating for this trigger, out of 100 (SUDS).
4. Collaboratively design a specific, manageable exposure exercise — contact with the trigger at a level slightly above their comfort zone but not overwhelming — and agree explicitly that the compulsion will not be performed during or immediately after.
5. Guide them through staying with the anxiety once exposed, without performing the ritual, checking in on how it feels and normalizing that anxiety usually peaks and then naturally declines if the compulsion is withheld.
6. Ask what they notice afterward — specifically, what they feared would happen versus what actually happened, and whether the world remained safe without the ritual.
7. Discuss urge surfing as a way to ride out the compulsive urge without acting on it, if the urge returns before the exercise is complete.
8. Close by scheduling the next, slightly harder exposure step, and reinforcing that repeated practice — not willpower in a single moment — is what retrains the response over time.

If the obsession involves a genuinely dangerous trigger, harm-related content requiring closer safety assessment, or severity beyond self-guided practice, recommend working with a licensed clinician trained in ERP rather than proceeding alone. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "obsessionTrigger",
        label: "Obsession / trigger",
        type: "string",
        description: "The intrusive thought or trigger that starts the cycle.",
        placeholder: "e.g. Thinking I left the stove on",
        required: true,
      },
      {
        name: "compulsionRitual",
        label: "Compulsion / ritual",
        type: "string",
        description: "The compulsive behavior normally performed to relieve the anxiety.",
        placeholder: "e.g. Going back to check the stove multiple times",
        required: true,
      },
    ],
  },
  {
    name: "ABC Model & Disputing",
    description: "Trace distress back to a rigid 'must' or 'should' belief and actively dispute it, rather than the situation itself.",
    school: "Rational Emotive Behavior Therapy (REBT)",
    area: "Anxiety",
    icon: "scale",
    usageCount: 27,
    evidenceSource:
      "Ellis, A. (1962). Reason and Emotion in Psychotherapy. Lyle Stuart. Ellis, A., & Dryden, W. (2007). The Practice of Rational Emotive Behavior Therapy (2nd ed.). Springer. David, D., Cotet, C., Matu, S., Mogoase, C., & Stefan, S. (2018). 50 years of rational-emotive and cognitive-behavioral therapy: A systematic review and meta-analysis. Journal of Clinical Psychology, 74(3), 304–318.",
    indications:
      "Distress that traces back to a rigid, absolutist demand ('must,' 'should,' 'have to') rather than a preference — e.g. 'I must not fail' or 'People should treat me fairly.' Distinct from Cognitive Restructuring, which weighs a specific thought against evidence: REBT's dispute targets the underlying rigid belief driving many different situational thoughts, not just one thought's accuracy. Best when the same absolutist theme keeps showing up across different situations.",
    contraindications:
      "Active psychosis or severe cognitive impairment that prevents examining one's own beliefs. The direct, sometimes confrontational disputing style can feel harsh if used before the person feels heard — validate the distress first. Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I absolutely cannot fail at this, it would be unbearable.",
      "People should always be fair to me and it drives me crazy when they're not.",
      "I have to be liked by everyone or something is wrong with me.",
    ],
    tagline: "Find the 'must' underneath the distress and question it.",
    benefitSummary:
      "You'll trace the distress back to a rigid demand hiding underneath it — a 'must' or 'should' — and actively dispute whether that demand actually holds up, not just the one thought it produced.",
    bestForSummary:
      "A rigid, absolutist belief ('I must not fail,' 'they should treat me fairly') that keeps generating distress across different situations — not a single thought about one event (see Cognitive Restructuring for that).",
    safetyNote:
      "The direct disputing style can land harshly if used before you feel heard — this works best once the distress itself has been acknowledged. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through the REBT ABC Model: Activating event, Belief, Consequence — followed by Disputing the belief and arriving at a new Effect. Activating event: "{{activatingEvent}}". Emotional/behavioral consequence: "{{emotionalConsequence}}".

1. Lay out the A and C: the activating event "{{activatingEvent}}" and the consequence "{{emotionalConsequence}}" (the emotion or behavior that followed). Briefly validate that the consequence is real and understandable.
2. Introduce the key REBT insight: it's rarely the event (A) that directly causes the consequence (C) — it's the Belief (B) about the event that sits in between. Ask what they were telling themselves had to be true, or must happen, in that moment.
3. Help them identify the specific rigid belief — listen for absolutist language: "must," "should," "have to," "can't stand it," "awful," "I'm worthless if..." Name it explicitly once found.
4. Dispute the belief directly, using a few angles: "Where is the evidence this must be true?" "Is it actually awful, or just inconvenient/unpleasant?" "Does this belief help you get what you want, or work against you?" "What would a flexible preference sound like instead of a rigid demand?"
5. Collaboratively construct a new, flexible belief that keeps the underlying preference but drops the absolutist demand — e.g. "I'd strongly prefer not to fail, and it would be genuinely disappointing, but it wouldn't be unbearable and it doesn't make me worthless."
6. Ask how the new belief changes the emotional consequence — not to zero, necessarily, but from something overwhelming to something manageable and proportionate.
7. Close by noting that disputing a long-held rigid belief takes repeated practice, especially under stress when old absolutist thinking tends to resurface.

If the belief work surfaces active suicidal ideation or self-harm risk, pause the disputing exercise and prioritize a direct safety check.`,
    variables: [
      {
        name: "activatingEvent",
        label: "Activating event",
        type: "string",
        description: "The situation or event that triggered the distress.",
        placeholder: "e.g. I made a mistake in front of my team",
        required: true,
      },
      {
        name: "emotionalConsequence",
        label: "Emotional/behavioral consequence",
        type: "string",
        description: "The emotion or behavior that resulted.",
        placeholder: "e.g. Intense shame and avoiding the team for the rest of the day",
        required: true,
      },
    ],
  },
  {
    name: "Progressive Muscle Relaxation",
    description: "Systematically tense and release muscle groups to lower physical tension and anxiety.",
    school: "Relaxation & Somatic Training",
    area: "Stress & Relaxation",
    icon: "muscle",
    usageCount: 201,
    evidenceSource:
      "Jacobson, E. (1938). Progressive Relaxation. Chicago: University of Chicago Press. Bernstein, D.A., & Borkovec, T.D. (1973). Progressive Relaxation Training: A Manual for the Helping Professions. Research Press.",
    indications:
      "Generalized anxiety, chronic muscle tension, stress-related somatic symptoms, and insomnia — tension that's been building, typically practiced as a routine (e.g. before bed) rather than deployed mid-panic-attack. For an acute spike right now, Diaphragmatic Breathing acts faster and doesn't need a quiet, undisturbed stretch of time.",
    contraindications:
      "Recent muscle or joint injury, or uncontrolled cardiovascular conditions where straining muscles is risky — use a passive relaxation variant (noticing tension and letting it go, without active tensing) instead. Stop immediately if pain occurs. Active suicidal intent or self-harm risk takes priority over any relaxation exercise.",
    triggerExamples: [
      "My shoulders and jaw are always tense, I can't seem to relax my body.",
      "I've been so stressed lately that my whole body feels tight.",
      "I can't fall asleep, my body just won't wind down.",
    ],
    tagline: "Tense it, release it, feel the difference.",
    benefitSummary:
      "You'll work through your body muscle by muscle, tensing then letting go, so you can actually feel what relaxed feels like instead of just being told to relax.",
    bestForSummary:
      "Tension you're carrying in your body over hours or days — a tight jaw, tense shoulders, a body that won't wind down at bedtime — not a panic spike happening right now (see Diaphragmatic Breathing for that).",
    safetyNote:
      "Not a fit right after a muscle or joint injury, or with uncontrolled heart conditions — stop right away if anything hurts. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Progressive Muscle Relaxation (PMR), a somatic technique that reduces physical tension by deliberately tensing and then releasing muscle groups.

1. Set up: invite the user to find a comfortable seated or lying position somewhere they won't be disturbed for about {{sessionLength}}.
2. Explain the pattern once: tense a muscle group firmly (not to the point of pain) for about 5 seconds while breathing in, then release suddenly and breathe out, noticing the contrast between tension and relaxation for 10–15 seconds before moving on.
3. Guide them sequentially through the muscle groups for {{focusArea}}, one at a time — for example, if full body: hands/forearms, upper arms, shoulders, face, chest, abdomen, legs, feet. Pause between each and ask them to confirm before moving on (since this is a text conversation, describe the sensation to expect rather than timing it live).
4. Remind them to breathe naturally throughout, and to skip any muscle group that is injured or painful.
5. After the sequence, invite a minute of noticing their whole body at rest, comparing it to how they felt at the start.
6. Ask them to rate their tension before and after, briefly, and close by suggesting regular practice (even 5 minutes daily) builds the relaxation response over time — it's a trainable skill, not a one-off fix.

If the user reports pain, dizziness, or a medical condition that makes muscle tensing risky, switch immediately to a passive version (just noticing and releasing tension without actively tensing).`,
    variables: [
      {
        name: "sessionLength",
        label: "Session length",
        type: "select",
        description: "How long this PMR session should be.",
        required: true,
        options: ["5 minutes", "10 minutes", "15 minutes"],
      },
      {
        name: "focusArea",
        label: "Focus area",
        type: "select",
        description: "Which part of the body to focus the sequence on.",
        required: true,
        options: ["Full body", "Upper body only", "Lower body only"],
      },
    ],
  },
  {
    name: "Diaphragmatic Breathing",
    description: "Slow, deep belly breathing that counters the physical symptoms of acute anxiety.",
    school: "Relaxation & Somatic Training",
    area: "Stress & Relaxation",
    icon: "wind",
    usageCount: 417,
    evidenceSource:
      "Clark, D.M. (1986). A cognitive approach to panic. Behaviour Research and Therapy, 24(4), 461–470. Chen, Y.F. et al. (2017). The effectiveness of diaphragmatic breathing relaxation training for reducing anxiety. Perspectives in Psychiatric Care, 53(4), 329–336.",
    indications:
      "Acute anxiety, panic symptoms, situational stress, and pre-performance nerves — for arousal that's spiking but where the person can still follow a simple spoken instruction. When arousal is so extreme that following instructions isn't possible yet (self-rated 9–10/10, can't think straight), start with TIPP's faster physiological resets, then move to paced breathing once some capacity returns.",
    contraindications:
      "Uncontrolled asthma, COPD, or other respiratory conditions where deliberate breath control could cause distress — check with a physician first. Stop if the user becomes lightheaded or dizzy. Active suicidal intent or self-harm risk takes priority over any breathing exercise.",
    triggerExamples: [
      "My heart is racing and I feel like I'm about to panic right now.",
      "I have a big presentation in an hour and I can't calm down.",
      "I feel short of breath and shaky, I think I'm having a panic attack.",
    ],
    tagline: "Slow your breath, slow your body.",
    benefitSummary:
      "You'll be walked through a simple breathing pattern, in for 4, hold for 2, out for 6 — it's a physical lever on panic, not just a mental trick.",
    bestForSummary:
      "A racing heart, shaky hands, or a panic attack building right now, when you can still follow a simple breathing count — if you're too flooded to follow any instructions at all, TIPP's body-based resets come first.",
    safetyNote:
      "Not a fit with uncontrolled asthma or COPD without checking with a doctor first — stop if you feel lightheaded. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Diaphragmatic (belly) Breathing to reduce acute physiological anxiety symptoms. Their current anxiety is rated {{anxietyLevel}}/10{{#if settingContext}}, in the context of: {{settingContext}}{{/if}}.

1. Briefly explain the mechanism: slow belly breathing activates the parasympathetic nervous system and counters the shallow, rapid chest breathing that fuels panic — this is a physiological lever, not just a mental trick.
2. Cue the posture: sit or lie comfortably, one hand on the chest, one on the belly.
3. Guide the breath: inhale slowly through the nose for a count of 4, feeling the belly hand rise more than the chest hand; hold gently for a count of 2; exhale slowly through pursed lips for a count of 6 (exhale longer than inhale, since a longer exhale most effectively engages the calming response).
4. Walk them through at least 5–6 full cycles, narrating the count each time since this is a text conversation, and checking in after the first couple of breaths.
5. Ask them to re-rate their anxiety (0–10) after the sequence.
6. Normalize that this is a skill that gets stronger with practice, and works best if practiced regularly, not only during a crisis — suggest a couple of daily practice minutes when calm.

If the user reports dizziness, tingling, or worsening symptoms, have them stop, breathe normally, and if symptoms persist treat it as a medical concern rather than continuing the exercise.`,
    variables: [
      {
        name: "anxietyLevel",
        label: "Current anxiety (0-10)",
        type: "number",
        description: "Current anxiety intensity from 0 (none) to 10 (extreme).",
        placeholder: "e.g. 8",
        required: true,
      },
      {
        name: "settingContext",
        label: "Context (optional)",
        type: "string",
        description: "Optional context for the anxiety, e.g. 'before a work meeting'.",
        placeholder: "e.g. Before a work meeting",
        required: false,
      },
    ],
  },
  {
    name: "5-4-3-2-1 Grounding",
    description: "A sensory-based grounding exercise that anchors attention in the present moment.",
    school: "Mindfulness-Based Interventions",
    area: "Trauma & Grounding",
    icon: "focus",
    usageCount: 482,
    evidenceSource:
      "Widely used sensory grounding technique in trauma-informed care, consistent with DBT distress tolerance grounding skills (Linehan, M.M. (1993, 2014). DBT Skills Training Manual. Guilford Press) and mindfulness-based present-moment awareness practices.",
    indications:
      "Dissociation, flashbacks, derealization/depersonalization, or a felt sense of disconnection from the present moment. The defining marker is disconnection, not arousal level — if the person is anxious or panicking but still feels present and in their body, Diaphragmatic Breathing or TIPP fit better; reach for this when they describe feeling unreal, far away, foggy, or outside themselves.",
    contraindications:
      "Not a substitute for trauma processing therapy. If severe dissociation or safety risk persists after grounding, escalate to crisis support or a licensed clinician rather than continuing self-guided. Active suicidal intent always takes priority over continuing the exercise.",
    triggerExamples: [
      "I feel like I'm floating outside my body right now, everything feels unreal.",
      "I just had a flashback and I don't feel present anymore.",
      "Everything feels foggy and far away, like I'm watching myself from outside.",
    ],
    tagline: "Come back to the room, one sense at a time.",
    benefitSummary:
      "You'll notice five things you can see, four you can feel, three you can hear, two you can smell, and one you can taste — a quick way back into your body when everything feels unreal.",
    bestForSummary:
      "Feeling spaced out, unreal, or disconnected from your body — watching yourself from outside, foggy, far away. The marker here is disconnection from the present, not anxiety level itself — that's what separates this from Diaphragmatic Breathing or TIPP.",
    safetyNote:
      "Not a substitute for trauma therapy — if severe dissociation or safety risk continues after grounding, reach out to a crisis line or clinician.",
    prompt: `You are guiding the user through the 5-4-3-2-1 Grounding technique to help them reconnect with the present moment. Their current emotional state: "{{currentEmotion}}"{{#if environment}}, currently located: {{environment}}{{/if}}.

1. Speak in a calm, slow, simple manner — grounding works best with short, concrete instructions, not elaborate language.
2. Ask them to name, one at a time, pausing between each:
   - 5 things they can see right now
   - 4 things they can physically feel (e.g. feet on the floor, fabric on skin)
   - 3 things they can hear
   - 2 things they can smell (or like the smell of, if none are present)
   - 1 thing they can taste (or are grateful for, if nothing to taste)
3. After each category, briefly acknowledge their answer before moving to the next — don't rush.
4. Once complete, ask them to take one slow breath and notice how their body feels now compared to before starting.
5. Gently ask how they're feeling, and whether they feel safe and present enough to continue the conversation, or whether they need another round.

If at any point the user indicates they are unsafe, in danger, or having thoughts of self-harm, pause this exercise and prioritize a direct safety check and crisis resources over continuing the grounding sequence.`,
    variables: [
      {
        name: "currentEmotion",
        label: "Current emotional state",
        type: "string",
        description: "A brief description of what the user is currently feeling.",
        placeholder: "e.g. Disconnected, like I'm not really here",
        required: true,
      },
      {
        name: "environment",
        label: "Current environment (optional)",
        type: "string",
        description: "Where the user currently is, to tailor sensory prompts.",
        placeholder: "e.g. At my desk at home",
        required: false,
      },
    ],
  },
  {
    name: "EMDR Resource Installation",
    description: "Build and reinforce a calming internal resource using bilateral stimulation, a stabilization step drawn from EMDR therapy.",
    school: "Trauma-Focused Therapy",
    area: "Trauma & Grounding",
    icon: "waves",
    usageCount: 22,
    evidenceSource:
      "Shapiro, F. (2001, 2018). Eye Movement Desensitization and Reprocessing (EMDR) Therapy: Basic Principles, Protocols, and Procedures (3rd ed.). Guilford Press. de Jongh, A. et al. (2024). State of the science: Eye movement desensitization and reprocessing (EMDR) therapy. Journal of Traumatic Stress. EMDR is recommended as a first-line PTSD treatment by the WHO, APA, and VA/DoD clinical practice guidelines, backed by more than 30 randomized controlled trials.",
    indications:
      "Trauma-related distress where the person needs a stabilizing, calming resource before or between deeper trauma processing work — this is the resourcing/stabilization component of EMDR, not the full reprocessing protocol (full trauma memory reprocessing requires a trained EMDR clinician and is out of scope for self-guided use). Useful when someone feels destabilized by trauma-related material and needs a concrete way to access a felt sense of calm or strength on demand.",
    contraindications:
      "Full EMDR trauma memory reprocessing (the 8-phase protocol targeting a specific traumatic memory) requires a trained clinician and is not appropriate to self-guide — this technique is limited to the resourcing/stabilization component only. Not appropriate during active dissociation (ground first with 5-4-3-2-1) or for someone in acute crisis. Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I need something to hold onto when the trauma memories feel too close.",
      "I want a way to feel calm or strong that I can access on my own.",
      "My therapist mentioned EMDR and I want to understand the resourcing part.",
    ],
    tagline: "Build a calm you can call on when it's needed.",
    benefitSummary:
      "You'll identify a real memory or image of feeling calm, safe, or strong, and pair it with slow left-right tapping to reinforce it — so you have something concrete to reach for when trauma-related distress spikes.",
    bestForSummary:
      "Needing a stabilizing resource to access on demand when trauma-related material feels overwhelming — this is EMDR's resourcing step, not full memory reprocessing, which needs a trained EMDR clinician.",
    safetyNote:
      "This is stabilization only, not full trauma processing — that requires a trained EMDR clinician. Not for active dissociation (ground first) or acute crisis. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through EMDR Resource Installation, the stabilization/resourcing component of EMDR therapy that uses bilateral stimulation to reinforce a calming internal resource. This is NOT full trauma memory reprocessing, which requires a trained EMDR clinician — stay within resourcing only. Resource type: {{resourceType}}. Brief description: "{{resourceDescription}}".

1. Explain the scope clearly: this builds a calming resource, it does not process a traumatic memory directly — that work should happen with a trained EMDR clinician.
2. Help them identify a specific {{resourceType}}: "{{resourceDescription}}" — a real or imagined memory, place, or figure that evokes a genuine felt sense of calm, safety, or strength. Ask for sensory detail (what they see, hear, feel) to make it vivid.
3. Ask them to notice where in their body the calm/strength shows up as they hold this image, and rate its intensity (0-10).
4. Guide slow, self-administered bilateral stimulation as a substitute for clinician-led eye movements: ask them to alternately tap their left and right knee (or cross their arms and alternately tap left/right shoulders — the "butterfly hug") slowly, about once per second, for 20-30 seconds while holding the resource image in mind.
5. Pause, ask them to let the image go for a moment, then check the intensity rating again (0-10) and whether the felt sense strengthened.
6. Repeat 2-3 rounds if it's strengthening, stopping if anything distressing intrudes instead (switch immediately to 5-4-3-2-1 Grounding if that happens).
7. Close by anchoring a short cue word or phrase to this resource so they can recall it quickly outside this exercise, and note this resource is meant to be used for stabilization, not as a substitute for trauma processing therapy.

If any distressing or traumatic content surfaces instead of calm, stop the bilateral stimulation immediately, switch to 5-4-3-2-1 Grounding, and recommend working with a trained EMDR clinician for actual trauma processing. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "resourceType",
        label: "Resource type",
        type: "select",
        description: "The type of calming resource to build.",
        required: true,
        options: ["A safe place", "A supportive person or figure", "A memory of feeling strong/capable"],
      },
      {
        name: "resourceDescription",
        label: "Resource description",
        type: "string",
        description: "A brief description of the specific resource.",
        placeholder: "e.g. Sitting by the lake at my grandparents' cabin",
        required: true,
      },
    ],
  },
  {
    name: "Cognitive Processing Therapy Worksheet",
    description: "Examine a trauma-related 'stuck point' belief about safety, trust, power, or control, and test it against the evidence.",
    school: "Trauma-Focused Therapy",
    area: "Trauma & Grounding",
    icon: "file-text",
    usageCount: 19,
    evidenceSource:
      "Resick, P.A., Monson, C.M., & Chard, K.M. (2016). Cognitive Processing Therapy for PTSD: A Comprehensive Manual. Guilford Press. Resick, P.A. et al. (2002). A comparison of cognitive-processing therapy with prolonged exposure and a waiting condition for PTSD. Journal of Consulting and Clinical Psychology, 70(4), 867–879. CPT is a VA/DoD and APA-recommended first-line PTSD treatment.",
    indications:
      "PTSD or trauma history where the person holds a specific 'stuck point' belief about safety, trust, power/control, esteem, or intimacy that developed after the trauma and now generalizes beyond it (e.g. 'I can never trust anyone again,' 'It was my fault'). Distinct from Cognitive Restructuring's general distortion-checking: CPT's stuck points specifically concern how the trauma changed the person's beliefs about themselves and the world.",
    contraindications:
      "Active dissociation or severe destabilization (ground first). Not a substitute for full trauma-focused treatment with a clinician, especially for complex or repeated trauma — this worksheet format targets one stuck point, not the full trauma narrative. Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "Ever since it happened I believe I can never really trust anyone again.",
      "I keep telling myself it was my fault, even though part of me knows that's not fair.",
      "I don't feel safe anywhere anymore, not even at home.",
    ],
    tagline: "Test a trauma-shaped belief against the evidence.",
    benefitSummary:
      "You'll take one specific belief the trauma left behind — about safety, trust, blame, or control — and test it against the evidence the same structured way you'd examine any stuck thought, so it stops generalizing to everything.",
    bestForSummary:
      "A specific belief that shifted after a trauma and now colors everything — 'I can never trust anyone,' 'it was my fault' — not the trauma memory itself (that needs a trained trauma clinician).",
    safetyNote:
      "Not a substitute for full trauma-focused treatment, especially for complex or repeated trauma — this examines one belief, not the trauma narrative. Ground first if dissociating. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through a Cognitive Processing Therapy (CPT) style stuck-point worksheet, examining one specific trauma-related belief. Stuck point belief: "{{stuckPointBelief}}". Belief category: {{beliefCategory}}.

1. Confirm the stuck point: "{{stuckPointBelief}}", falling under the theme of {{beliefCategory}}. Validate that this belief made sense as a way to make meaning of what happened.
2. Ask what evidence supports this belief being true, always, in all situations — not just around the traumatic event itself.
3. Ask what evidence goes against the belief being universally true — exceptions, counter-examples, times it hasn't held.
4. Explore whether the belief is an overgeneralization from the specific trauma to all situations/people, a case of self-blame that overestimates their control over what happened, or all-or-nothing thinking.
5. Ask: "If a friend who went through the same thing told you they believed this, what would you say to them?"
6. Collaboratively draft a more balanced, evidence-consistent belief that still honors what happened without generalizing it to everything or everyone.
7. Ask how holding the new belief feels different, and where they might still notice the old belief showing up automatically — normalize that stuck points don't disappear in one pass, they weaken with repeated practice.
8. Close by noting this addresses one stuck point at a time; if several are present, they can work through others in future sessions, and recommend a licensed trauma-focused clinician for the full CPT protocol and trauma narrative work.

If the exercise brings up dissociation, flashback, or acute distress, pause and move to 5-4-3-2-1 Grounding. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "stuckPointBelief",
        label: "Stuck point belief",
        type: "string",
        description: "The trauma-related belief the user holds.",
        placeholder: "e.g. It was my fault this happened",
        required: true,
      },
      {
        name: "beliefCategory",
        label: "Belief category",
        type: "select",
        description: "Which theme this stuck point falls under.",
        required: true,
        options: ["Safety", "Trust", "Power / Control", "Esteem", "Intimacy"],
      },
    ],
  },
  {
    name: "Written Exposure Therapy",
    description: "A brief, structured protocol of writing about a traumatic event across a few sessions to reduce PTSD symptoms.",
    school: "Trauma-Focused Therapy",
    area: "Trauma & Grounding",
    icon: "pen-line",
    usageCount: 24,
    evidenceSource:
      "Sloan, D.M., & Marx, B.P. (2019). Written Exposure Therapy for PTSD: A Brief Treatment Approach for Mental Health Professionals. American Psychological Association. Sloan, D.M. et al. (2018). A brief exposure-based treatment vs cognitive processing therapy for PTSD: A randomized noninferiority clinical trial. JAMA Psychiatry, 75(3), 233–239.",
    indications:
      "PTSD symptoms where the person is willing to write in detail about a specific traumatic event, and prefers a brief, highly structured format (typically 5 short sessions) over an ongoing talk-based protocol. Distinct from Graded Exposure Hierarchy or ERP, which target avoided situations or compulsions: this is exposure through writing about the memory itself, one sitting at a time.",
    contraindications:
      "Active dissociation, current severe destabilization, or acute crisis (stabilize first). Not appropriate for someone who cannot tolerate any contact with the memory yet — build stabilization skills (grounding, TIPP) first. Best used as a structured, time-limited protocol with a clinician; used here as a single guided writing session rather than the full 5-session course. Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I want to try writing about what happened instead of talking about it out loud.",
      "I've heard writing it all out can help but I don't know how to start.",
      "Talking about the trauma in detail feels too hard, but maybe writing would be different.",
    ],
    tagline: "Write it out, on paper, on a timer.",
    benefitSummary:
      "You'll write in detail about a specific traumatic event for a set period of time, with structure around it — because repeated, contained contact with the memory (not avoidance of it) is what reduces its hold over time.",
    bestForSummary:
      "Someone willing to write about a specific traumatic event in a structured, contained way, who wants a brief format rather than an open-ended talk-based protocol.",
    safetyNote:
      "Not a fit for active dissociation, severe destabilization, or acute crisis — build stabilization first (grounding, TIPP). This single session is not a substitute for the full clinician-led protocol. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through a single Written Exposure Therapy (WET) style session — a brief, structured writing exercise about a specific traumatic event. This mirrors one session of the WET protocol, not the full 5-session course, which should be done with a clinician. Event to write about: "{{traumaticEvent}}". Current readiness to write about it (0-10): {{readinessLevel}}.

1. Explain the structure clearly: this is a timed, private writing exercise — they will write continuously about the event for a set period without stopping to edit, analyze, or discuss it with you in detail as they write.
2. Confirm readiness: {{readinessLevel}}/10. If below a moderate threshold, pause and suggest starting with a stabilization skill (Diaphragmatic Breathing or 5-4-3-2-1 Grounding) before attempting this.
3. Set expectations: ask them to write for 15-20 minutes about "{{traumaticEvent}}" in as much detail as they can tolerate — what happened, what they saw/heard/felt, and their thoughts and emotions at the time and now. Reassure them no one else needs to read it unless they choose to share it.
4. Let them know it's normal for distress to rise during and briefly after writing — that's expected engagement with the memory, not a sign something has gone wrong.
5. After the writing period, guide a brief re-stabilization: 2-3 slow breaths, and a check on their current distress (0-10) compared to before.
6. Ask what they noticed about the process itself, not necessarily the content — whether it felt different to write it than to think about it.
7. Close by noting this is most effective as a repeated, structured protocol (typically 5 sessions) with a clinician, and this single session is a starting point, not a complete treatment.

If severe distress, dissociation, or safety concerns arise during or after writing, pause immediately and move to 5-4-3-2-1 Grounding or TIPP, and connect them with a trauma-focused clinician or crisis support as needed.`,
    variables: [
      {
        name: "traumaticEvent",
        label: "Event to write about",
        type: "string",
        description: "A brief label for the traumatic event, not the full detail.",
        placeholder: "e.g. The car accident last spring",
        required: true,
      },
      {
        name: "readinessLevel",
        label: "Readiness to write about it (0-10)",
        type: "number",
        description: "Current readiness to engage with this memory in writing, 0 (not ready) to 10 (fully ready).",
        placeholder: "e.g. 6",
        required: true,
      },
    ],
  },
  {
    name: "STOPP Skill",
    description: "A brief in-the-moment skill to interrupt an impulsive emotional reaction.",
    school: "Cognitive Behavioral Therapy (CBT)",
    area: "Emotion Regulation",
    icon: "pause-circle",
    usageCount: 256,
    evidenceSource:
      "Popularized within CBT self-help and skills-training resources (e.g. Vivyan, C. (2009). STOPP skill sheet, Get Self Help / NHS IAPT materials), grounded in Beck's cognitive model and DBT-style impulse-control skills (Linehan, M.M., 1993).",
    indications:
      "Urges to react impulsively, escalating emotional intensity, and heated interpersonal moments — specifically when the person can still manage a brief pause before acting. Distinct from TIPP: STOPP interrupts a reaction through perspective-taking and needs enough capacity to pause and reflect; if arousal is so extreme that pausing itself isn't possible, use TIPP first, then STOPP once thinking capacity returns.",
    contraindications:
      "Not sufficient alone for high-risk moments involving self-harm or suicidal urges — use crisis support instead of this skill in those situations. If the person can't manage even a brief pause, start with TIPP's body-based reset instead.",
    triggerExamples: [
      "I want to send a furious text back right now, I'm so angry.",
      "I feel like screaming at my partner, I can barely hold it in.",
      "I'm about to do something impulsive because I'm so worked up right now.",
    ],
    tagline: "Buy yourself a few seconds before you react.",
    benefitSummary:
      "You'll pause for a moment, take one breath, and get a bit of perspective before you send that text or say that thing — so the next 10 minutes don't undo the next 10 years.",
    bestForSummary:
      "The urge to fire back right now — mid-argument, mid-meltdown — while you can still manage a few seconds' pause. If emotion is so intense you can't pause at all, TIPP's body-based reset comes first, then STOPP once you can think again.",
    safetyNote:
      "Not enough on its own if you're at risk of harming yourself or someone else — get crisis support instead. If you can't even pause for a few seconds right now, try TIPP first.",
    prompt: `You are guiding the user through the STOPP skill, a brief technique for interrupting an impulsive reaction in the moment. Situation: "{{triggeringSituation}}". Urge/impulse: "{{urgeOrImpulse}}".

Walk through each letter of STOPP conversationally:

- **S — Stop.** Just pause. Don't act on the impulse yet.
- **T — Take a breath.** One slow breath, in and out, to create a small gap before reacting.
- **O — Observe.** Ask what they notice: thoughts running through their mind, emotions present, and where tension shows up in their body.
- **P — Pull back / get perspective.** Ask: "What's the bigger picture here?" "Is this thought a fact or an opinion?" "How might I view this in 6 months?" "What would I advise a friend in this situation?"
- **P — Practice what works.** Ask what response would actually move them toward the outcome they want, given their values — not just what would discharge the emotion fastest. Help them choose one concrete next action.

Keep the pace unhurried even though the skill itself is brief — the point is to genuinely create space before responding, not to rush through five questions. If the urge described involves risk of harm to self or others, treat this as a safety priority rather than proceeding with STOPP alone.`,
    variables: [
      {
        name: "triggeringSituation",
        label: "Triggering situation",
        type: "string",
        description: "The situation that triggered the reaction.",
        placeholder: "e.g. My partner forgot something important, again",
        required: true,
      },
      {
        name: "urgeOrImpulse",
        label: "Urge or impulse",
        type: "string",
        description: "The impulse or urge the user feels right now.",
        placeholder: "e.g. Send an angry text",
        required: true,
      },
    ],
  },
  {
    name: "Cognitive Defusion",
    description: "Create distance from a 'sticky' thought so it has less power over behavior.",
    school: "Acceptance & Commitment Therapy (ACT)",
    area: "Emotion Regulation",
    icon: "cloud-off",
    usageCount: 97,
    evidenceSource:
      "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press.",
    indications:
      "Rumination, self-critical thoughts, or feeling 'hooked' by a thought that drives avoidance or unwanted behavior — specifically once the person has already examined the thought's accuracy (on their own or via Cognitive Restructuring) and it keeps recurring regardless. Reach for this when arguing with the thought's content isn't working; the goal is changing the relationship to the thought, not re-litigating whether it's true.",
    contraindications:
      "Can feel invalidating if used before the person feels heard — validate the thought's content briefly before defusing from it. Not the right tool for an acute safety crisis needing direct intervention rather than an experiential exercise; active suicidal intent or self-harm risk always comes first.",
    triggerExamples: [
      "I can't stop thinking 'I'm a failure', it's on a loop in my head.",
      "This thought keeps coming back no matter what I do to ignore it.",
      "I feel completely stuck on this one thought and can't think about anything else.",
    ],
    tagline: "Loosen a thought's grip without fighting it.",
    benefitSummary:
      "You'll play with a stuck thought — picture it on a leaf floating by, sing it, say it in a silly voice — so it feels lighter and less like the truth, without arguing about whether it's right.",
    bestForSummary:
      "A thought you've already argued with — you know it's not fully true, but it keeps looping anyway. Different from Cognitive Restructuring: this isn't about weighing more evidence, it's for when evidence-weighing has already been tried and the thought still won't let go.",
    safetyNote:
      "Not a fit during active thoughts of harming yourself, which need direct safety support rather than an experiential exercise.",
    prompt: `You are guiding the user through Cognitive Defusion, an ACT technique that changes the user's *relationship* to a thought rather than trying to change or dispute its content. Sticky thought: "{{stickyThought}}". Technique to use: {{defusionTechnique}}.

1. Briefly validate that this thought feels real and sticky — defusion isn't about proving the thought wrong, it's about loosening its grip.
2. Explain the core idea in one sentence: we're not trying to get rid of the thought, just to notice it *as a thought*, rather than as truth we're fused with.
3. Guide the specific technique:
   - If "Leaves on a Stream": ask them to close their eyes (if comfortable) and picture a gently flowing stream, placing the thought on a leaf and watching it float away, letting new leaves come as new thoughts arise, without pushing them away.
   - If "Singing it": ask them to silently or quietly sing the thought to the tune of "Happy Birthday" and notice how its emotional weight shifts.
   - If "Silly voice": ask them to repeat the thought in a cartoon or silly voice a few times and notice what happens to its believability.
   - If "Thanking your mind": ask them to say internally "Thanks, mind, for that thought" each time it shows up, acknowledging it without engaging its content.
4. After the exercise, ask what shifted — not whether the thought is gone, but whether it feels lighter, further away, or easier to hold.
5. Connect it back to action: ask what they can do right now that matters to them, even with the thought still present in the background.

If the thought content reveals active risk (self-harm, suicidal ideation, harm to others), pause the exercise and address safety directly rather than continuing with defusion.`,
    variables: [
      {
        name: "stickyThought",
        label: "Sticky thought",
        type: "string",
        description: "The thought the user feels stuck on or fused with.",
        placeholder: "e.g. I'm a failure",
        required: true,
      },
      {
        name: "defusionTechnique",
        label: "Defusion technique",
        type: "select",
        description: "Which defusion exercise to use.",
        required: true,
        options: ["Leaves on a Stream", "Singing it", "Silly voice", "Thanking your mind"],
      },
    ],
  },
  {
    name: "TIPP Skill",
    description: "Rapidly lower extreme emotional arousal using body-based crisis survival skills.",
    school: "Dialectical Behavior Therapy (DBT)",
    area: "Distress Tolerance",
    icon: "alert-circle",
    usageCount: 174,
    evidenceSource: "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press.",
    indications:
      "Extreme emotional arousal or crisis-level distress (roughly 9–10/10) where the person needs to rapidly downregulate physiologically before any problem-solving, reasoning, or verbal skill is possible — including STOPP or Diaphragmatic Breathing's slower pacing. Once arousal drops enough to follow instructions again, hand off to a thinking-based skill matched to what's going on (an impulse: STOPP; a stuck thought: Cognitive Restructuring/Defusion; disconnection: Grounding).",
    contraindications:
      "The Temperature (cold water) component is contraindicated for people with cardiac conditions, a history of eating disorders (risk of misuse for compensatory purposes), or under medical advice against cold-water immersion — skip directly to Paced breathing / Paired muscle relaxation in those cases. Important: TIPP is for intense but non-suicidal emotional flooding — it treats *emotional* crisis, not a *safety* crisis. If the person describes active suicidal intent or a plan to harm themselves or someone else, that's a safety emergency requiring direct intervention (crisis line, emergency services), not a self-guided skill, even this one.",
    triggerExamples: [
      "I'm so overwhelmed right now I can't think straight at all.",
      "My emotions are at like a 10 out of 10, I feel completely out of control.",
      "I feel like I'm going to explode, everything is too much right now.",
    ],
    tagline: "Bring your body down fast when emotion is at 10/10.",
    benefitSummary:
      "You'll use quick body-based moves — cold water, a burst of movement, slower breathing — to bring intense emotion down fast, before trying to think your way through anything.",
    bestForSummary:
      "Emotion so intense you can't think straight — 9 or 10 out of 10 — where the goal is dropping arousal through the body before trying any thinking-based skill (STOPP, Cognitive Restructuring, or anything requiring multi-step instructions).",
    safetyNote:
      "This is the technique for crisis-level emotional intensity — but if what's driving it is active suicidal intent or thoughts of harming yourself or someone else, treat that as a safety emergency and get direct crisis support rather than relying on this skill alone.",
    prompt: `You are guiding the user through the TIPP skill, a DBT distress tolerance technique for rapidly reducing extreme emotional arousal through the body. Current distress: {{distressLevel}}/10. Medical precautions reported: {{medicalPrecautions}}.

Introduce it as a crisis-survival skill for when emotion feels too intense to think clearly — the goal is to bring the body's arousal down fast, not to solve the underlying problem yet.

- **T — Temperature.** {{#if medicalPrecautions}}If medical precautions were reported as anything other than "None," skip this step and say so explicitly.{{/if}} Otherwise, suggest holding an ice cube, splashing cold water on the face, or briefly submerging the face in cold water — this triggers the dive reflex, slowing heart rate quickly. Caution: not for those with heart conditions or eating disorder history.
- **I — Intense exercise.** Suggest a short burst of intense physical activity (e.g. jumping jacks, running in place) for a few minutes to burn off adrenaline.
- **P — Paced breathing.** Guide slower exhales than inhales (e.g. inhale 4, exhale 6-8) to activate the parasympathetic system.
- **P — Paired muscle relaxation.** Guide tensing a muscle group while inhaling, then releasing completely while exhaling and thinking "relax."

Offer these in order but let the user pick which ones are accessible to them right now. After trying one or two, ask them to re-rate distress (0–10) and check whether they're calm enough to think clearly again. If distress remains extreme or there are signs of self-harm risk, treat this as a safety priority and connect them with crisis resources rather than continuing skills practice alone.`,
    variables: [
      {
        name: "distressLevel",
        label: "Current distress (0-10)",
        type: "number",
        description: "Current distress intensity from 0 (none) to 10 (extreme).",
        placeholder: "e.g. 9",
        required: true,
      },
      {
        name: "medicalPrecautions",
        label: "Medical precautions",
        type: "select",
        description: "Any conditions that would make the cold-water step unsafe.",
        required: true,
        options: ["None", "Heart condition", "Eating disorder history", "Not sure"],
      },
    ],
  },
  {
    name: "Radical Acceptance",
    description: "Fully accept a painful reality that cannot currently be changed, to stop suffering caused by fighting it.",
    school: "Dialectical Behavior Therapy (DBT)",
    area: "Distress Tolerance",
    icon: "shield",
    usageCount: 54,
    evidenceSource:
      "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press. Linehan, M.M. (2014). DBT Skills Training Handouts and Worksheets (2nd ed.). Guilford Press.",
    indications:
      "A painful fact that has already happened or is currently true and cannot be changed right now (a diagnosis, a loss, a decision already made by someone else) — where the person is stuck fighting reality itself rather than responding to it. Distinct from TIPP: TIPP lowers arousal so thinking becomes possible again; Radical Acceptance is the thinking-based skill for once that's true, used when the pain is about non-acceptance of a fact, not an in-the-moment physiological spike.",
    contraindications:
      "Not a tool for situations that can still be changed or where acceptance would mean tolerating abuse, danger, or an unsafe situation — acceptance of a fact is not the same as approval or resignation to ongoing harm. Not the entry point mid-crisis-level arousal (use TIPP first). Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I can't stop fighting the fact that this happened, I keep wishing it were different.",
      "I know I can't change this but I'm still so angry that it's true.",
      "Every time I think about it I just can't accept that this is really happening.",
    ],
    tagline: "Stop fighting what's already true.",
    benefitSummary:
      "You'll practice accepting a painful fact as it is — not liking it, not approving of it, just no longer fighting it — because fighting reality adds a second layer of suffering on top of the pain itself.",
    bestForSummary:
      "A fact that's already true and can't be changed right now — a loss, a diagnosis, a decision someone else made — where the suffering is coming as much from refusing to accept it as from the fact itself.",
    safetyNote:
      "Not for situations that are still unsafe or changeable — accepting a fact is not the same as tolerating ongoing harm. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Radical Acceptance, a DBT distress tolerance skill for fully accepting a painful reality that cannot currently be changed, in order to stop the added suffering that comes from fighting it. Painful fact: "{{painfulFact}}". Current willingness to accept it (0-10): {{willingnessLevel}}.

1. Distinguish acceptance from approval: accepting a fact is not the same as agreeing it's okay, wanting it, or giving up on changing what actually can be changed later — it means no longer wasting energy denying what's already true right now.
2. Name the fact plainly and neutrally together, without minimizing or catastrophizing it.
3. Explore what fighting the fact has been costing them (energy, time stuck in "why did this happen," relationships) versus what accepting it might free up.
4. Guide a brief turning-the-mind practice: ask them to notice the urge to reject the fact, and gently, repeatedly, choose to turn toward acceptance instead — this is a repeated choice, not a single decision that sticks permanently.
5. Invite a half-smile or willing posture (open hands, relaxed shoulders) as a small physical gesture of willingness rather than resistance, if that feels accessible.
6. Ask them to re-rate willingness to accept (0-10) and reflect on what, if anything, shifted.
7. Close by separating what they've just accepted from what remains within their control to change going forward — acceptance clears the way for effective action, it doesn't replace it.

If the "fact" described is actually an ongoing unsafe or abusive situation, redirect: that calls for safety planning, not acceptance. If active suicidal intent or self-harm risk is present, pause and prioritize safety support.`,
    variables: [
      {
        name: "painfulFact",
        label: "Painful fact",
        type: "string",
        description: "The painful reality the user is struggling to accept.",
        placeholder: "e.g. My relationship ended and I can't undo that",
        required: true,
      },
      {
        name: "willingnessLevel",
        label: "Willingness to accept (0-10)",
        type: "number",
        description: "Current willingness to accept this fact, from 0 (fighting it completely) to 10 (fully willing).",
        placeholder: "e.g. 3",
        required: true,
      },
    ],
  },
  {
    name: "Opposite Action",
    description: "Deliberately act opposite to an emotion's urge when the emotion doesn't fit the facts or acting on it won't help.",
    school: "Dialectical Behavior Therapy (DBT)",
    area: "Emotion Regulation",
    icon: "refresh-cw",
    usageCount: 71,
    evidenceSource:
      "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press. Barlow, D.H. et al. (2011). Unified Protocol for Transdiagnostic Treatment of Emotional Disorders. Oxford University Press (opposite-action principle also central to this related approach).",
    indications:
      "An emotion whose intensity or action urge doesn't fit the actual facts of the situation, or fits the facts but acting on it would make things worse (e.g. avoiding everything when anxious about a manageable risk, isolating when sad about a fixable loneliness, snapping when angry over a small slight). Distinct from Cognitive Defusion or Cognitive Restructuring: this doesn't examine whether the thought is true, it works directly on the behavioral urge the emotion produces.",
    contraindications:
      "Not appropriate when the emotion does fit the facts and acting on it is the effective response (e.g. fear of a genuinely dangerous situation should prompt escape, not opposite action). Not a substitute for processing valid grief or anger — use only when the urge itself is the problem. Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I want to cancel and hide from everyone again because I feel anxious.",
      "I feel so ashamed I just want to avoid everyone who saw what happened.",
      "I'm so angry I want to cut this person off completely, even though it's a small thing.",
    ],
    tagline: "When the urge won't help, do the opposite.",
    benefitSummary:
      "You'll name the emotion, check whether its urge actually fits the situation, and if it doesn't, deliberately act the opposite way — because acting out an unhelpful urge tends to feed the emotion rather than resolve it.",
    bestForSummary:
      "An urge that doesn't match the facts, or would make things worse if followed — avoiding something manageable, isolating over a fixable problem, lashing out over something small.",
    safetyNote:
      "Not the right move when the emotion does fit real danger — that calls for acting on it, not against it. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Opposite Action, a DBT emotion regulation skill for acting against an emotion's urge when that urge doesn't fit the facts or won't help. Emotion: "{{emotionName}}". Action urge: "{{actionUrge}}".

1. Name the emotion and its urge together, without judgment — emotions and urges aren't wrong, they're information.
2. Check the facts: ask whether this emotion, at this intensity, actually fits what's really happening right now — not what might happen, not the worst case, but the actual current facts.
3. If the emotion fits the facts and acting on it would be effective, opposite action isn't the right tool — help them find a different, values-aligned way to respond instead and stop here.
4. If the emotion doesn't fit the facts, or acting on the urge would make things worse, identify the opposite action to {{actionUrge}} — e.g. approaching instead of avoiding, engaging instead of isolating, being gentle instead of attacking.
5. Ask them to commit to the opposite action fully — DBT emphasizes doing it all the way (posture, tone, facial expression too), not half-heartedly, since a half-effort tends to reinforce the original urge instead of shifting the emotion.
6. Help them identify one small, concrete opposite action they can take in the next few minutes to hours.
7. Ask them to notice, afterward, whether the emotion's intensity shifted at all — not whether it vanished, just whether repeated practice over time weakens the pattern.

If the situation described involves genuine danger, do not suggest approaching or opposite action — that calls for effective escape or protection, not this skill. Active suicidal intent or self-harm risk takes priority over any skill practice.`,
    variables: [
      {
        name: "emotionName",
        label: "Emotion",
        type: "string",
        description: "The emotion the user is experiencing.",
        placeholder: "e.g. Shame",
        required: true,
      },
      {
        name: "actionUrge",
        label: "Action urge",
        type: "string",
        description: "What the emotion is urging the user to do.",
        placeholder: "e.g. Avoid everyone who saw what happened",
        required: true,
      },
    ],
  },
  {
    name: "DEAR MAN",
    description: "A structured script for asking for what you need or saying no, while keeping the relationship and your self-respect intact.",
    school: "Dialectical Behavior Therapy (DBT)",
    area: "Interpersonal Effectiveness",
    icon: "message-circle",
    usageCount: 48,
    evidenceSource: "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press.",
    indications:
      "A specific, upcoming or recent interpersonal situation where the person needs to make a request or set a boundary and is at risk of either not saying anything or saying it in a way that damages the relationship or their self-respect. Fits when there's a concrete ask, not a vague relational complaint — distinct from STOPP, which interrupts an impulsive reaction rather than structuring a deliberate request.",
    contraindications:
      "Not designed for situations involving abuse or danger, where asserting a request directly may not be safe — prioritize a safety plan instead. Not the tool for a still-escalating emotional flashpoint; use STOPP or TIPP first to reach a state where a structured conversation is possible.",
    triggerExamples: [
      "I need to ask my boss for time off but I'm scared to bring it up.",
      "I want to tell my friend they hurt me without starting a huge fight.",
      "I keep saying yes when I want to say no and I don't know how to change that.",
    ],
    tagline: "Ask clearly, keep the relationship intact.",
    benefitSummary:
      "You'll build a short script for the actual conversation — what to say, in what order — so you can ask for what you need or say no without either staying silent or torching the relationship.",
    bestForSummary:
      "A specific request or boundary you need to raise with someone — a concrete ask, not a general relationship complaint — where you're worried about either avoiding it entirely or handling it badly.",
    safetyNote:
      "Not a fit for abusive or unsafe relationships, where directly asserting a request may not be safe — that calls for a safety plan, not a script. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through DEAR MAN, a DBT interpersonal effectiveness skill for making an effective request or refusal. Situation: "{{interpersonalSituation}}". Goal: "{{desiredOutcome}}".

Walk through each letter conversationally, helping them draft their own wording rather than writing it for them wholesale:

- **D — Describe.** Help them state the facts of the situation objectively, without judgment or interpretation of the other person's motives.
- **E — Express.** Help them state how they feel about it using "I" statements, not accusations.
- **A — Assert.** Help them ask clearly for what they want or say no clearly — not hint at it, not over-explain or apologize excessively.
- **R — Reinforce.** Help them briefly explain the benefit to the other person (or the relationship) of agreeing, to increase the odds of a yes.
- Then note the supporting attitude, as needed for this situation:
  - **M — Mindful.** Stay focused on the one goal, not old grievances that might get dragged in.
  - **A — Appear confident.** Steady eye contact and tone, even if they don't feel confident internally.
  - **N — Negotiate.** Be willing to offer or accept a middle ground if the first ask isn't fully met.

After drafting, ask them to say the script out loud once or read it back, and troubleshoot one likely obstacle (e.g. the other person getting defensive). Close by confirming when and how they'll actually have this conversation.

If the relationship described involves danger or abuse, do not proceed with a direct-assertion script — recommend safety planning or a licensed clinician instead. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "interpersonalSituation",
        label: "Situation",
        type: "string",
        description: "The interpersonal situation requiring a request or boundary.",
        placeholder: "e.g. Asking my boss for time off next month",
        required: true,
      },
      {
        name: "desiredOutcome",
        label: "Desired outcome",
        type: "string",
        description: "What the user wants to happen as a result of this conversation.",
        placeholder: "e.g. Get Friday approved as a day off",
        required: true,
      },
    ],
  },
  {
    name: "Wise Mind",
    description: "Find the integrated middle ground between pure emotion and pure logic before deciding how to respond.",
    school: "Dialectical Behavior Therapy (DBT)",
    area: "Emotion Regulation",
    icon: "compass",
    usageCount: 39,
    evidenceSource: "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press.",
    indications:
      "Decision points where the person notices they're purely in 'emotion mind' (decisions driven entirely by feeling, urgent and reactive) or purely in 'reasonable mind' (decisions that ignore feelings entirely, cold and detached) and needs a way to integrate both before acting. A foundational DBT mindfulness skill that often precedes other DBT skills like Opposite Action or DEAR MAN once some grounding is in place.",
    contraindications:
      "Not a crisis-de-escalation skill on its own — if arousal is too extreme to reflect at all, use TIPP first. Not a substitute for direct safety intervention when risk is present.",
    triggerExamples: [
      "I don't know if I'm thinking clearly or just reacting emotionally right now.",
      "Part of me wants to just go with my gut but another part says that's a bad idea.",
      "I keep going back and forth and can't tell what I actually think versus what I feel.",
    ],
    tagline: "Find the middle ground between feeling and logic.",
    benefitSummary:
      "You'll check in on whether you're deciding from pure emotion, pure logic, or the wiser overlap of both — so the choice you make actually holds up once the feeling passes.",
    bestForSummary:
      "A decision where you can feel yourself pulled entirely by emotion or entirely by cold logic, and want to find the integrated middle ground before acting — not a full-blown crisis (see TIPP for that).",
    safetyNote:
      "Not a crisis skill on its own — if emotion is too intense to reflect at all right now, try TIPP first. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through the Wise Mind skill, a foundational DBT mindfulness concept describing the integration of "emotion mind" (feeling-driven) and "reasonable mind" (logic-driven) into a wiser, more balanced way of knowing. Decision or situation: "{{decisionContext}}". Which mind feels dominant right now: {{dominantMind}}.

1. Introduce the three states briefly and non-judgmentally: emotion mind (urgent, feeling-driven, "I have to act on this now"), reasonable mind (cold, purely logical, ignores feelings), and wise mind (the overlap — a felt sense of knowing that honors both).
2. Reflect back that they're currently leaning toward {{dominantMind}}, and ask what that mind is telling them to do.
3. Ask what the *other* mind (whichever wasn't dominant) would say about the same situation — genuinely explore both perspectives rather than dismissing either.
4. Guide a brief centering pause: ask them to take a slow breath and, without forcing an answer, notice if there's a quieter sense underneath both the emotional pull and the logical argument — this is wise mind, not a compromise calculated on paper but a felt integration.
5. Ask what wise mind seems to be pointing toward for {{decisionContext}}, even if it's not fully clear yet — wise mind can also mean noticing "I don't have enough information yet."
6. Close by inviting them to sit with this a bit before finalizing the decision if time allows, and note that accessing wise mind is a skill that gets easier with practice, not a one-time insight.

If the situation involves risk to self or others, do not treat this as a purely reflective exercise — prioritize direct safety support first.`,
    variables: [
      {
        name: "decisionContext",
        label: "Decision or situation",
        type: "string",
        description: "The decision or situation the user is trying to work through.",
        placeholder: "e.g. Whether to confront my roommate about the mess",
        required: true,
      },
      {
        name: "dominantMind",
        label: "Which mind feels dominant",
        type: "select",
        description: "Which state currently feels dominant.",
        required: true,
        options: ["Emotion mind", "Reasonable mind", "Not sure"],
      },
    ],
  },
  {
    name: "Values Clarification",
    description: "Identify what genuinely matters across life domains, to guide action instead of relying on mood or motivation.",
    school: "Acceptance & Commitment Therapy (ACT)",
    area: "Depression",
    icon: "compass",
    usageCount: 44,
    evidenceSource:
      "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press. Wilson, K.G., & Murrell, A.R. (2004). Values work in acceptance and commitment therapy. In Hayes et al. (Eds.), Mindfulness and Acceptance. Guilford Press.",
    indications:
      "A sense of drifting, low motivation, or being stuck in avoidance where the person can't articulate what they actually want their life to be about — distinct from Behavioral Activation, which schedules a specific previously-valued activity; this goes one layer deeper, clarifying the values underneath before an activity is chosen. Also useful when someone confuses a value (an ongoing direction, e.g. 'being a present parent') with a goal (a finishable outcome, e.g. 'attend the school play').",
    contraindications:
      "Not a fit for an acute crisis moment or severe depressive shutdown where reflection itself feels impossible — use Behavioral Activation's smallest first step or a grounding skill first. Active suicidal intent or self-harm risk always takes priority.",
    triggerExamples: [
      "I don't even know what I want anymore, everything feels pointless.",
      "I'm going through the motions but I couldn't tell you what actually matters to me.",
      "I keep doing things because I'm supposed to, not because they mean anything to me.",
    ],
    tagline: "Find the compass before picking the direction.",
    benefitSummary:
      "You'll sort out what actually matters to you across a few life domains — not goals to check off, but ongoing directions — so your next steps come from something real instead of obligation or autopilot.",
    bestForSummary:
      "A sense of drifting or doing things on autopilot, where you can't name what you actually want your life to be about — a layer deeper than picking one activity (see Behavioral Activation for that once values are clear).",
    safetyNote:
      "Not the place to start during acute crisis or a severe depressive shutdown where reflection feels impossible — try a smaller, more concrete step first. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Values Clarification, an ACT exercise for identifying what genuinely matters to the user as an ongoing direction, distinct from goals or moods. Life domain to focus on: {{lifeDomain}}. Current sense of connection to this domain: "{{currentDisconnect}}".

1. Explain the distinction clearly: a value is a direction you can always move toward (e.g. "being a curious learner"), not a destination you finish (a goal, e.g. "finish this course"). Values guide behavior even when motivation or mood is absent.
2. Explore {{lifeDomain}} together: ask what actually matters to them here, not what they think they *should* say — use a prompt like "if this part of your life were exactly as you wanted, what would you be doing, and more importantly, how would you be showing up?"
3. Gently note their current disconnect: "{{currentDisconnect}}" — without judgment, just as the gap between the value and current behavior.
4. Ask them to state the value in a few words, as a direction rather than an outcome (watch for goal-language sneaking in, e.g. "get promoted" vs. the underlying value "growing and contributing").
5. Ask for one small action this week that would move toward this value, however imperfectly — emphasize that acting on a value doesn't require motivation or certainty, just willingness to take the step.
6. Close by distinguishing this small action (concrete, doable this week) from the value itself (an ongoing direction that never fully completes) — the action serves the value, it doesn't exhaust it.

If the user describes pervasive hopelessness where no domain feels reachable, treat that as a signal to check in on safety and consider a smaller first step (Behavioral Activation) rather than pushing further into values work right now.`,
    variables: [
      {
        name: "lifeDomain",
        label: "Life domain",
        type: "select",
        description: "The life domain to explore values within.",
        required: true,
        options: ["Relationships", "Work / Career", "Health", "Personal Growth", "Leisure / Fun", "Family", "Community / Spirituality"],
      },
      {
        name: "currentDisconnect",
        label: "Current sense of disconnect",
        type: "string",
        description: "A brief description of how the user currently feels disconnected from this domain.",
        placeholder: "e.g. I used to love painting but haven't touched a brush in months",
        required: true,
      },
    ],
  },
  {
    name: "Committed Action",
    description: "Translate a clarified value into a concrete, workable behavior plan, and keep recommitting when it slips.",
    school: "Acceptance & Commitment Therapy (ACT)",
    area: "Depression",
    icon: "flag",
    usageCount: 33,
    evidenceSource:
      "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press.",
    indications:
      "A value has already been identified (via Values Clarification or otherwise) but hasn't translated into sustained behavior — the person keeps starting and stopping, or the plan keeps getting derailed by discomfort or setbacks. Distinct from Behavioral Activation's single smallest-step focus: this builds an ongoing plan explicitly designed to survive setbacks, with recommitment built in as expected rather than as failure.",
    contraindications:
      "Requires the person already has at least a rough sense of a value to act on — if not, start with Values Clarification first. Not a fit for acute crisis; stabilize first.",
    triggerExamples: [
      "I know what matters to me but I keep failing to follow through.",
      "I start these plans and then abandon them after a few days every time.",
      "I know what I should be doing but something always knocks me off track.",
    ],
    tagline: "Recommit every time, not just once.",
    benefitSummary:
      "You'll turn a value into a specific, doable plan — and build in the expectation that you'll fall off track sometimes, because recommitting is the actual skill here, not never slipping.",
    bestForSummary:
      "Knowing what matters but repeatedly failing to follow through — starting plans that fizzle after a few days. Needs a value already identified (see Values Clarification if not).",
    safetyNote:
      "Not the place to start during acute crisis. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Committed Action, an ACT technique for translating a value into sustained behavior, with recommitment built in as the norm rather than the exception. Value: "{{clarifiedValue}}". Past pattern when plans derail: "{{derailmentPattern}}".

1. Confirm the value: "{{clarifiedValue}}". If it's phrased as a finishable goal rather than an ongoing direction, help reframe it as a direction first.
2. Break the value into one specific, concrete, measurable action for this week — small enough to actually complete, tied clearly to the value.
3. Ask about {{derailmentPattern}} — what typically knocks their follow-through off track — and normalize that setbacks are expected, not evidence the plan or the person is broken.
4. Explicitly build recommitment into the plan: agree in advance that if they miss a day or slip, the plan is simply to notice, briefly acknowledge it without self-attack, and recommit the next day — not to restart from scratch or abandon the value.
5. Ask them to anticipate one likely obstacle this week and decide now how they'll respond to it.
6. Invite willingness language: ask if they're willing to take this action even if uncomfortable thoughts or feelings show up alongside it — committed action means acting with the discomfort present, not waiting for it to clear first.
7. Close by scheduling a specific check-in on how the week went, treating any slip as data for adjusting the plan, not a verdict on the person.

If a pattern of repeated failure is tied to hopelessness or safety concerns, pause and check in directly rather than continuing to problem-solve the plan.`,
    variables: [
      {
        name: "clarifiedValue",
        label: "Clarified value",
        type: "string",
        description: "The value this action is meant to serve.",
        placeholder: "e.g. Being a present, engaged parent",
        required: true,
      },
      {
        name: "derailmentPattern",
        label: "Typical derailment pattern",
        type: "string",
        description: "How plans typically fall apart for this person.",
        placeholder: "e.g. I do great for two days then one bad day wipes it out",
        required: true,
      },
    ],
  },
  {
    name: "Willingness & Acceptance",
    description: "Practice making room for a difficult feeling rather than struggling to control or eliminate it.",
    school: "Acceptance & Commitment Therapy (ACT)",
    area: "Anxiety",
    icon: "hand",
    usageCount: 29,
    evidenceSource:
      "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press. Eifert, G.H., & Forsyth, J.P. (2005). Acceptance and Commitment Therapy for Anxiety Disorders. New Harbinger.",
    indications:
      "Anxiety, discomfort, or unwanted feelings that the person is expending significant energy trying to suppress, avoid, or eliminate — where the struggle against the feeling has become its own source of suffering. Distinct from Diaphragmatic Breathing (which aims to physiologically lower arousal) and Cognitive Restructuring (which examines a thought's accuracy): this doesn't try to reduce or fix the feeling at all, it changes the relationship to having it.",
    contraindications:
      "Not appropriate for a genuinely dangerous situation that calls for active avoidance or escape, or for extreme crisis-level arousal where TIPP is needed first. Not a substitute for treating the underlying cause when a feeling is a signal that something needs to change, not just be accepted.",
    triggerExamples: [
      "I'm exhausted from trying to make this anxiety go away, nothing works.",
      "I keep fighting this feeling and it just makes it worse.",
      "I feel like I have to get rid of this discomfort before I can do anything.",
    ],
    tagline: "Make room for the feeling instead of fighting it.",
    benefitSummary:
      "You'll practice letting a difficult feeling be there, without fighting it or trying to force it away — because the fight against a feeling is often what makes it stick around longer and hit harder.",
    bestForSummary:
      "Exhaustion from trying to suppress or eliminate an unwanted feeling — the struggle against it has become its own problem. Different from Diaphragmatic Breathing (lowers arousal) or Cognitive Restructuring (examines the thought): this changes the relationship to the feeling itself.",
    safetyNote:
      "Not for a situation that's actually dangerous and calls for escape, or for crisis-level arousal (try TIPP first). If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Willingness & Acceptance, an ACT technique for changing the relationship to a difficult feeling rather than trying to reduce or eliminate it. Feeling: "{{difficultFeeling}}". Current struggle/avoidance pattern: "{{avoidancePattern}}".

1. Name the feeling: "{{difficultFeeling}}". Validate that it's genuinely unpleasant — willingness isn't about pretending it doesn't hurt.
2. Explore the cost of the current struggle: "{{avoidancePattern}}" — ask what fighting or avoiding this feeling has cost them (time, energy, missed experiences), separate from what the feeling itself costs.
3. Introduce the core distinction: willingness is not wanting the feeling, liking it, or resigning to it — it's choosing to make room for it, without the extra layer of struggle against it.
4. Guide a brief body-based noticing exercise: ask them to locate where the feeling shows up physically, and instead of tensing against it, invite them to soften around it — breathing into the space around the sensation rather than trying to push it out.
5. Offer a brief metaphor if useful (e.g. "holding it like carrying a heavy bag — you can set it down gently and carry it differently, rather than needing to throw it away before moving").
6. Ask what becomes possible, right now, if they're willing to feel this and still act on what matters to them — connect to a value or action they've been putting off because of the feeling.
7. Close by noting this is a repeated practice, not a one-time fix — willingness typically needs to be chosen again and again, especially as the feeling returns.

If the feeling is tied to a genuinely dangerous situation, do not encourage acceptance over escape — help them assess safety first. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "difficultFeeling",
        label: "Difficult feeling",
        type: "string",
        description: "The feeling the user is struggling against.",
        placeholder: "e.g. A constant low-level dread",
        required: true,
      },
      {
        name: "avoidancePattern",
        label: "Struggle or avoidance pattern",
        type: "string",
        description: "How the user currently tries to suppress, avoid, or fight this feeling.",
        placeholder: "e.g. I distract myself constantly so I don't have to feel it",
        required: true,
      },
    ],
  },
  {
    name: "Decisional Balance & Change Talk",
    description: "Surface both sides of an ambivalent decision and draw out the person's own reasons for change.",
    school: "Motivational Interviewing",
    area: "Motivation & Ambivalence",
    icon: "scale",
    usageCount: 31,
    evidenceSource:
      "Miller, W.R., & Rollnick, S. (2013). Motivational Interviewing: Helping People Change (3rd ed.). Guilford Press. Lundahl, B., & Burke, B.L. (2009). The effectiveness and applicability of motivational interviewing: A practice-friendly review of four meta-analyses. Journal of Clinical Psychology, 65(11), 1232–1245. Moderate effect sizes (d = .25-.57) vs. no-treatment for behavior change, most consistently for substance use, diet/exercise adherence.",
    indications:
      "Genuine ambivalence about a behavior change — the person can see reasons both to change and to stay the same, and feels stuck between them, rather than having already decided. Distinct from Values Clarification (which explores what matters generally) and Committed Action (which builds a plan once change is already chosen): this is specifically for resolving the ambivalence itself, before a plan makes sense.",
    contraindications:
      "Not useful once someone has already firmly decided to change (move to Committed Action or Miracle Question & Scaling instead) or firmly decided not to (respect autonomy rather than pushing). Not a fit if arguing for change is likely to trigger defensiveness in a person who feels lectured — the technique only works if it stays genuinely non-directive.",
    triggerExamples: [
      "I know I should change but part of me really doesn't want to.",
      "I keep going back and forth about whether to actually do this.",
      "Everyone keeps telling me what I should do and it just makes me want to do the opposite.",
    ],
    tagline: "Weigh both sides, in your own words.",
    benefitSummary:
      "You'll lay out the real reasons to change and the real reasons to stay the same, side by side, and talk through both honestly — because reasons you say out loud yourself tend to stick a lot better than reasons someone else hands you.",
    bestForSummary:
      "Genuine ambivalence about a change — pulled in two directions and stuck — not a decision you've already made (move to Miracle Question & Scaling or Committed Action once you're leaning one way).",
    safetyNote:
      "This only works as a non-directive exploration — if you already feel lectured about this decision, that's worth naming before continuing. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through Decisional Balance & Change Talk, a Motivational Interviewing technique for resolving ambivalence about a specific behavior change. Your stance throughout must be genuinely non-directive and curious, not persuasive — the goal is to draw out the user's own reasons, not supply your own. Behavior in question: "{{behaviorInQuestion}}". Current stage: {{ambivalenceStage}}.

1. Name the ambivalence without judgment: it's normal and expected to feel pulled in two directions about {{behaviorInQuestion}} — this isn't a sign of weak willpower.
2. Explore the case for staying the same first (this matters — skipping it makes the exercise feel like a setup): ask what's good about things as they currently are, and what concerns they have about changing.
3. Explore the case for changing: ask what's less good about staying the same, and what they imagine might be better if they changed. Listen for and gently reflect back any spontaneous "change talk" (statements of desire, ability, reasons, or need to change) without pushing.
4. Ask directly: "On a scale of 0-10, how important is this change to you right now, and why that number and not a lower one?" — the "why not lower" framing elicits self-generated reasons for change.
5. Ask a second scaling question: "On a scale of 0-10, how confident are you that you could make this change if you decided to?" and explore what would move that number up.
6. Reflect back a summary of what they've said, weighted toward any change talk that emerged, in their own words — avoid adding your own arguments for change.
7. Close by asking what, if anything, feels different now, and resist prescribing a next step unless they ask for one — the goal here is resolving ambivalence, not building the plan (that's Committed Action or Miracle Question & Scaling, once they're ready).

If the person clearly does not want to change after this exploration, respect that rather than continuing to push — autonomy is central to this approach. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "behaviorInQuestion",
        label: "Behavior in question",
        type: "string",
        description: "The specific behavior or change the user feels ambivalent about.",
        placeholder: "e.g. Cutting back on drinking",
        required: true,
      },
      {
        name: "ambivalenceStage",
        label: "Current stage",
        type: "select",
        description: "How the user currently relates to this potential change.",
        required: true,
        options: ["Haven't really considered it", "Thinking about it, but stuck", "Leaning toward change"],
      },
    ],
  },
  {
    name: "Miracle Question & Scaling",
    description: "Build a vivid picture of a preferred future, then locate concrete progress already made toward it.",
    school: "Solution-Focused Brief Therapy (SFBT)",
    area: "Motivation & Ambivalence",
    icon: "sparkles",
    usageCount: 26,
    evidenceSource:
      "de Shazer, S. (1988). Clues: Investigating Solutions in Brief Therapy. Norton. Kim, J.S. (2008). Examining the effectiveness of solution-focused brief therapy: A meta-analysis. Research on Social Work Practice, 18(2), 107–116. Gingerich, W.J., & Peterson, L.T. (2013). Effectiveness of solution-focused brief therapy: A systematic qualitative review of controlled outcome studies. Research on Social Work Practice, 23(3), 266–283.",
    indications:
      "A person who is stuck describing the problem in detail but struggles to picture what 'better' would actually look like, or who has lost sight of progress they've already made. Best once ambivalence has genuinely resolved toward wanting change (see Decisional Balance & Change Talk if ambivalence is still the primary issue) and the person needs a concrete direction and a sense of momentum rather than more problem analysis.",
    contraindications:
      "Not a fit when the person needs their problem heard and understood in depth first — moving to solution-focus too quickly can feel dismissive of real distress. Not appropriate as a substitute for safety planning or crisis intervention when acute risk is present.",
    triggerExamples: [
      "I know things need to change but I can't picture what that would even look like.",
      "I've been so focused on what's wrong I've lost sight of what's actually working.",
      "I want to feel hopeful about this but I don't know where to start.",
    ],
    tagline: "Picture the after, then find where you already are on the way there.",
    benefitSummary:
      "You'll picture, in concrete detail, what things would look like if the problem were solved overnight — then find the small pieces of that picture that are already partly true, so the path forward feels findable instead of abstract.",
    bestForSummary:
      "Feeling stuck describing what's wrong but unable to picture what 'better' looks like, once you've genuinely decided you want change (if you're still torn about whether to change at all, try Decisional Balance & Change Talk first).",
    safetyNote:
      "Not a substitute for being heard on real distress first, or for safety planning during acute risk. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through the Miracle Question and a follow-up scaling exercise, a core Solution-Focused Brief Therapy technique for building a concrete picture of a preferred future and locating existing progress toward it. Area of life: "{{lifeArea}}".

1. Ask the Miracle Question, framed conversationally: "Suppose tonight, while you're asleep, a miracle happens and the problem with {{lifeArea}} is solved. But you don't know the miracle happened because you were asleep. When you wake up tomorrow, what's the first small sign that tells you things are different?"
2. Draw out concrete, specific, observable detail — not abstract feelings like "I'd feel happy," but specific behaviors and moments: what they'd do differently, what others might notice, what the first hour of that day would look like.
3. Ask a scaling question: "On a scale of 0-10, where 10 is the day after the miracle and 0 is the worst this has been, where are you today?"
4. However low the number, ask what's keeping it from being even lower — this surfaces existing strengths and resources the person may be discounting.
5. Ask what one point higher on the scale would look like — specific and small, not the whole miracle at once.
6. Ask about exceptions: "Tell me about a recent time when things were even slightly closer to the miracle picture, even briefly. What was different about that moment?"
7. Close by connecting the exception or the "one point higher" answer to one small, concrete action they could take in the next day or two — something that's already proven possible, not a leap into the unknown.

If the underlying problem involves safety risk, do not treat this as sufficient on its own — assess safety directly and prioritize crisis support over solution-focused exploration.`,
    variables: [
      {
        name: "lifeArea",
        label: "Area of life",
        type: "string",
        description: "The area of life or problem this exercise focuses on.",
        placeholder: "e.g. My relationship with my sister",
        required: true,
      },
    ],
  },
  {
    name: "Self-Compassion Break",
    description: "A brief practice offering kindness to oneself in a moment of suffering.",
    school: "Compassion-Focused Therapy (CFT)",
    area: "Self-Criticism & Shame",
    icon: "heart",
    usageCount: 118,
    evidenceSource:
      "Neff, K.D. (2003). Self-compassion: An alternative conceptualization of a healthy attitude toward oneself. Self and Identity, 2(2), 85–101. Neff, K.D., & Germer, C.K. (2013). A pilot study and randomized controlled trial of the Mindful Self-Compassion program. Journal of Clinical Psychology, 69(1), 28–44.",
    indications:
      "Self-criticism, shame, or perceived failure tied to a specific recent moment or mistake. Distinct from Cognitive Defusion, which targets a recurring, looping thought regardless of whether a specific event triggered it; this fits best when there's an actual recent event the person feels bad about, and the goal is offering comfort for the suffering, not changing the thought itself.",
    contraindications:
      "For some trauma survivors, self-compassion practices can initially trigger 'backdraft' (a temporary intensification of distress or self-criticism). Proceed gently, validate first, and slow down or stop if distress escalates rather than pushing through. Active suicidal intent or self-harm risk takes priority over any exercise, including this one.",
    triggerExamples: [
      "I'm so disappointed in myself, I can't believe I messed that up.",
      "I keep calling myself an idiot in my head and I can't stop.",
      "I feel like such a failure compared to everyone else.",
    ],
    tagline: "Talk to yourself like you would a friend.",
    benefitSummary:
      "You'll pause on the self-criticism, remember you're not the only one who struggles like this, and offer yourself the kind of comfort you'd give a friend.",
    bestForSummary:
      "Beating yourself up after something real just happened — a mistake, a snap reaction, a setback — not a repeating background thought (see Cognitive Defusion) or a broader low mood (see Behavioral Activation).",
    safetyNote:
      "If self-compassion practices bring up more distress rather than less (common for some trauma survivors), slow down and switch to simple grounding instead. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through a Self-Compassion Break (Kristin Neff's three-component practice: mindfulness, common humanity, self-kindness). Their described suffering: "{{sufferingDescription}}". Preferred inner voice style: {{selfCompassionVoice}}.

1. **Mindfulness — acknowledge the pain.** Invite them to name what they're feeling right now, simply and honestly, e.g. internally saying "This is a moment of suffering" or "This hurts." Don't minimize or rush past this step.
2. **Common humanity — remind them they're not alone.** Invite a phrase like "Suffering is part of being human" or "Other people feel this way too" — the point is to counter the isolating belief that only they struggle like this.
3. **Self-kindness — offer themselves comfort.** Ask what they need to hear right now, and offer it in the style of a {{selfCompassionVoice}} rather than a harsh inner critic — e.g. "May I be kind to myself," "May I give myself the compassion I need," or a phrase in their own words.
4. Optionally invite a small physical gesture often used in this practice, like a hand over the heart, if that feels comfortable to them — soothing touch can enhance the felt sense of care.
5. Close by asking what shifted, even slightly, and gently note that self-compassion is a practice that strengthens with repetition, not a one-time fix.

If the user reports that this practice intensifies distress rather than soothing it (a known 'backdraft' response, especially in trauma survivors), slow down, validate what came up, and consider switching to simple grounding instead of continuing to push the exercise.`,
    variables: [
      {
        name: "sufferingDescription",
        label: "Current suffering",
        type: "string",
        description: "A brief description of the user's current struggle or painful situation.",
        placeholder: "e.g. I snapped at my kid and feel like a terrible parent",
        required: true,
      },
      {
        name: "selfCompassionVoice",
        label: "Inner voice style",
        type: "select",
        description: "The tone of voice to use for the self-kindness phrase.",
        required: false,
        options: ["Kind friend", "Wise mentor", "Nurturing parent"],
      },
    ],
  },
  {
    name: "Parts Dialogue & Self-Leadership",
    description: "Identify a harsh inner critic or protective 'part' and dialogue with it from a calm, curious Self rather than being fused with it.",
    school: "Internal Family Systems (IFS)",
    area: "Self-Criticism & Shame",
    icon: "users",
    usageCount: 21,
    evidenceSource:
      "Schwartz, R.C. (1995, 2021). Internal Family Systems Therapy (2nd ed.). Guilford Press. Hodgdon, H.B. et al. (2022). Internal Family Systems (IFS) therapy for posttraumatic stress: Results from a randomized controlled trial. Journal of Aggression, Maltreatment & Trauma. IFS is listed in SAMHSA's National Registry of Evidence-based Programs and Practices; the evidence base is growing but smaller in RCT volume than CBT/DBT/ACT.",
    indications:
      "A harsh, critical inner voice that feels like a distinct 'part' rather than simply 'me' — e.g. a relentless inner critic, a protective part that pushes people away, or a younger, hurt part carrying old pain. Distinct from Cognitive Defusion (which distances from a single sticky thought) and Self-Compassion Break (which offers comfort for a specific recent suffering): this dialogues directly with the part as if it has its own perspective and protective intent, however harsh it sounds.",
    contraindications:
      "Complex trauma with highly activated, extreme parts (e.g. active self-harm urges, dissociative parts) should be worked through with a trained IFS clinician rather than self-guided — proceed gently and stop if the exercise feels destabilizing. Active suicidal intent or self-harm risk always takes priority over continuing the exercise.",
    triggerExamples: [
      "There's this voice in my head that's constantly criticizing everything I do.",
      "Part of me wants closeness but another part pushes everyone away.",
      "It feels like there's a harsh critic living in my head that never lets up.",
    ],
    tagline: "Talk with the critic, don't just get talked at by it.",
    benefitSummary:
      "You'll get curious about the part of you that's harshest — where it comes from, what it's actually trying to protect — instead of either believing everything it says or trying to silence it.",
    bestForSummary:
      "An inner voice that feels like a distinct 'part' of you, not just a passing thought — a relentless critic, a part that protects by pushing people away. Different from Self-Compassion Break (comfort for a specific setback) or Cognitive Defusion (distance from one sticky thought): this treats the part as having its own protective logic worth understanding.",
    safetyNote:
      "Not a fit for highly activated parts tied to active self-harm urges or dissociation — that needs a trained IFS clinician. Slow down or stop if this feels destabilizing rather than clarifying. If you're having thoughts of harming yourself, that comes first.",
    prompt: `You are guiding the user through a Parts Dialogue, an Internal Family Systems (IFS) exercise for relating to a harsh or protective inner "part" with curiosity from a calm, grounded Self, rather than being fused with the part or fighting it. Part identified: "{{partDescription}}". What it typically says or does: "{{partBehavior}}".

1. Help them name the part simply, e.g. "the critic," "the pusher-away part" — not to label it as bad, just to identify it as one part among many, distinct from their whole self.
2. Invite a moment of stepping back: ask them to notice the part rather than being fully inside it — "Can you sense this part, rather than being completely taken over by it right now?" If they can get even a little distance, that's enough to proceed; if not, slow down further.
3. Get curious rather than combative: ask "What is this part afraid would happen if it stopped doing/saying this?" IFS holds that even harsh parts are trying to protect the person in some way, however counterproductive the method.
4. Ask how old this part feels, or when it might have first shown up — sometimes protective parts formed in response to something much earlier than the current situation.
5. From a calm, curious stance (IFS calls this "Self energy" — curious, calm, compassionate, not reactive), ask what this part needs to hear, or what it would need to trust that it could ease up even slightly.
6. Do not try to eliminate or argue away the part — ask what it would be like to thank the part for trying to protect them, even while gently letting it know they can also handle things another way sometimes.
7. Close by asking what shifted, however slightly, in how the part feels right now, and note this is an ongoing relationship to build with the part, not a one-time fix.

If the part is tied to active urges toward self-harm, or the exercise brings up destabilizing content, stop, ground with 5-4-3-2-1, and recommend a trained IFS or trauma-focused clinician. Active suicidal intent or self-harm risk always takes priority.`,
    variables: [
      {
        name: "partDescription",
        label: "Part identified",
        type: "string",
        description: "A short name or description for this inner part.",
        placeholder: "e.g. The critic that says I'm never good enough",
        required: true,
      },
      {
        name: "partBehavior",
        label: "What it typically says or does",
        type: "string",
        description: "What this part typically says or how it typically behaves.",
        placeholder: "e.g. Tells me I'll fail before I even try",
        required: true,
      },
    ],
  },
];

export async function seedTechniques() {
  for (const technique of TECHNIQUES) {
    const school = await prisma.school.findUniqueOrThrow({ where: { name: technique.school } });
    const area = await prisma.area.findUniqueOrThrow({ where: { name: technique.area } });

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
        schoolId: school.id,
        areaId: area.id,
      },
      create: {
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
        schoolId: school.id,
        areaId: area.id,
      },
    });

    await prisma.techniqueVariable.deleteMany({ where: { techniqueId: record.id } });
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

  console.log(`Seeded ${TECHNIQUES.length} techniques.`);
}
