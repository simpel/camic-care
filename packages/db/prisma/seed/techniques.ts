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
  category: string;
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
    category: "Anxiety",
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
    category: "Depression",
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
    category: "Anxiety",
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
    name: "Progressive Muscle Relaxation",
    description: "Systematically tense and release muscle groups to lower physical tension and anxiety.",
    school: "Relaxation & Somatic Training",
    category: "Stress & Relaxation",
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
    category: "Stress & Relaxation",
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
    category: "Trauma & Grounding",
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
    name: "STOPP Skill",
    description: "A brief in-the-moment skill to interrupt an impulsive emotional reaction.",
    school: "Cognitive Behavioral Therapy (CBT)",
    category: "Emotion Regulation",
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
    category: "Emotion Regulation",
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
    category: "Distress Tolerance",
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
    name: "Self-Compassion Break",
    description: "A brief practice offering kindness to oneself in a moment of suffering.",
    school: "Compassion-Focused Therapy (CFT)",
    category: "Self-Criticism & Shame",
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
];

export async function seedTechniques() {
  for (const technique of TECHNIQUES) {
    const school = await prisma.school.findUniqueOrThrow({ where: { name: technique.school } });
    const category = await prisma.category.findUniqueOrThrow({ where: { name: technique.category } });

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
        categoryId: category.id,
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
        categoryId: category.id,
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
