import { prisma } from "../../src/index";

const SCHOOLS = [
  {
    name: "Cognitive Behavioral Therapy (CBT)",
    description:
      "Structured, present-focused therapy that identifies and restructures unhelpful thoughts and behaviors to relieve psychological distress.",
  },
  {
    name: "Relaxation & Somatic Training",
    description:
      "Body-based techniques that reduce physiological arousal by training the relaxation response through breath and muscle control.",
  },
  {
    name: "Mindfulness-Based Interventions",
    description:
      "Practices derived from mindfulness meditation that build present-moment, non-judgmental awareness to reduce reactivity to distressing thoughts and sensations.",
  },
  {
    name: "Acceptance & Commitment Therapy (ACT)",
    description:
      "A mindfulness-based behavioral therapy that builds psychological flexibility through acceptance, cognitive defusion, and values-based action.",
  },
  {
    name: "Dialectical Behavior Therapy (DBT)",
    description:
      "A skills-based therapy combining CBT with mindfulness and acceptance strategies, originally developed for emotion dysregulation and crisis states.",
  },
  {
    name: "Compassion-Focused Therapy (CFT)",
    description:
      "An approach that cultivates self-compassion and soothes the threat system to counter shame and self-criticism.",
  },
  {
    name: "Rational Emotive Behavior Therapy (REBT)",
    description:
      "The original cognitive-behavioral model, developed by Albert Ellis, that targets rigid 'musts' and 'shoulds' underneath distress and disputes them directly.",
  },
  {
    name: "Trauma-Focused Therapy",
    description:
      "Structured protocols developed specifically to process traumatic memories and shift trauma-related beliefs, including EMDR and written/cognitive trauma processing.",
  },
  {
    name: "Motivational Interviewing",
    description:
      "A collaborative, non-confrontational counseling style that resolves ambivalence about change by drawing out a person's own reasons for it.",
  },
  {
    name: "Solution-Focused Brief Therapy (SFBT)",
    description:
      "A goal-oriented approach that concentrates on existing strengths, exceptions to the problem, and a concrete vision of the preferred future, rather than analyzing root causes.",
  },
  {
    name: "Internal Family Systems (IFS)",
    description:
      "A model that works with distinct inner 'parts' (such as a harsh inner critic or an exile carrying old pain) to restore leadership from a calm, compassionate Self.",
  },
];

// The public-facing entry point into the technique catalog — one editorial
// page per area (apps/web/app/areas/[slug]/page.tsx). heroBody is Markdown
// (rendered via react-markdown + remark-gfm, see area-markdown.tsx) written
// in an evidence-based, inverted-pyramid style: the direct answer first,
// then supporting mechanism, then next steps — no emojis, short sentences,
// headings that preview the facts below. A `{{technique:slug}}` marker on
// its own line renders that technique's live card (TechniqueInlineCard) at
// that point in the article — used for whichever technique the surrounding
// paragraph is actually about, not every technique in the area (the full
// list still renders below the article on the area page). Slugs come from
// techniques.ts's `slugify(name)`.
const AREAS = [
  {
    name: "Anxiety",
    slug: "anxiety",
    icon: "Waves",
    description:
      "Techniques targeting excessive worry, fear, and anticipatory anxiety.",
    heroBody: `Anxiety improves fastest when two things happen together: the worry itself gets
challenged, and the avoidance that feeds it gets reduced. Neither alone works as well as both
combined.

## Why Anxiety Persists

Anxiety is a feedback loop, not a single event. A worry appears, it feels threatening, so the
situation gets avoided. Avoidance brings short-term relief. That relief teaches the brain the
threat was real — so the next encounter feels bigger, not smaller.

Two mechanisms keep the loop running:

- **Distorted threat estimation.** Worry tends to overweight worst-case outcomes and
  underweight the evidence against them.
- **Negative reinforcement.** Escaping a feared situation reduces anxiety immediately, which
  strengthens the urge to escape again next time.

## Correcting the Thought

**Cognitive Restructuring** interrupts the first mechanism. It walks a specific worry through a
fixed sequence — state the thought, list the evidence for and against it, then write a more
accurate alternative. The goal is precision, not positivity: a worry doesn't need to be
disproven, just weighed against what's actually known.

{{technique:cognitive-restructuring}}

## Reducing the Avoidance

The other half of the loop needs a different tool. [Graded Exposure Hierarchy](/library/techniques/graded-exposure-hierarchy)
ranks avoided situations from mildly uncomfortable to most feared, then works up that ladder one
confirmed step at a time. Each completed step provides direct evidence against the threat
estimate, which is what actually updates it — reassurance alone does not.

## Next Steps

Start with whichever mechanism is more active right now. A racing, repetitive thought points to
Cognitive Restructuring. A pattern of canceling plans or postponing tasks points to Graded
Exposure Hierarchy.`,
  },
  {
    name: "Depression",
    slug: "depression",
    icon: "Sunrise",
    description:
      "Techniques targeting low mood, withdrawal, and loss of activity.",
    heroBody: `Low mood is treated most directly by changing behavior first, not by waiting for
motivation to return. Motivation tends to follow action, not precede it.

## The Withdrawal Cycle

Depression narrows activity. Tasks that used to feel worthwhile start to feel pointless, so they
get skipped. Skipping removes a source of accomplishment or connection, which lowers mood
further — a cycle that is easy to miss from the inside because each individual skip feels
minor.

| Stage | What happens | Effect on mood |
| --- | --- | --- |
| Trigger | Low energy or low interest | Neutral |
| Avoidance | A planned or routine activity gets skipped | Short-term relief |
| Consequence | Fewer sources of accomplishment or connection | Mood drops further |
| Repetition | The next activity feels even less worth attempting | Cycle deepens |

## The Corrective Technique

**Behavioral Activation** breaks the cycle at the avoidance stage. Rather than requiring
motivation as a precondition, it schedules one small, specific, low-effort action — independent
of how much anyone feels like doing it — and treats the resulting mood shift as the outcome,
not the input.

{{technique:behavioral-activation}}

Three properties make an activity a good starting point:

1. **Specific.** "A ten-minute walk at 5pm," not "get more exercise."
2. **Low-effort.** Small enough that skipping it has no good excuse.
3. **Previously valued.** Something that mattered before mood dropped, even if it currently
   feels pointless.

## Next Steps

Pick one activity that fits all three properties above and schedule it for today, not
"sometime this week." Behavioral Activation works through repetition — one action rarely
changes mood on its own, but a week of small, completed actions reliably does.`,
  },
  {
    name: "Stress & Relaxation",
    slug: "stress-relaxation",
    icon: "Leaf",
    description:
      "Techniques that reduce physiological arousal and general life stress.",
    heroBody: `Chronic stress is a physiological state, not only a mental one, and it responds
directly to body-based techniques — often faster than talking through the cause does.

## What Stress Does to the Body

Sustained stress keeps the sympathetic nervous system engaged past the point it's useful:
shallow breathing, elevated heart rate, and chronically tensed muscle groups. The body stays
prepared for a threat that has already passed, and it does not stand down automatically.

- **Breath shortens and moves to the chest**, reducing oxygen efficiency.
- **Muscle groups — jaw, shoulders, neck — stay contracted** without conscious awareness.
- **Baseline heart rate and blood pressure stay elevated**, even at rest.

## The Fastest Lever

**Diaphragmatic Breathing** acts on the autonomic nervous system directly: slow, deep breaths
through the diaphragm engage the vagus nerve, which triggers the parasympathetic ("rest and
digest") response and measurably lowers heart rate within minutes. It needs no privacy or
props, which makes it the right starting point under acute time pressure.

{{technique:diaphragmatic-breathing}}

## For Tension Breathing Doesn't Clear

[Progressive Muscle Relaxation](/library/techniques/progressive-muscle-relaxation) works on the same
system from a different angle — deliberately tensing a muscle group for several seconds, then
releasing it, producing a felt contrast between "tense" and "relaxed" that's easier to recognize
and reproduce later. It takes longer than a breathing exercise but reaches tension that breath
alone sometimes doesn't.

## Next Steps

Under acute time pressure, start with Diaphragmatic Breathing. For end-of-day tension that
breathing alone doesn't clear, follow with Progressive Muscle Relaxation.`,
  },
  {
    name: "Trauma & Grounding",
    slug: "trauma-grounding",
    icon: "Anchor",
    description:
      "Techniques that stabilize the present moment during dissociation or overwhelming distress.",
    heroBody: `The fastest way to reduce dissociation or trauma-related overwhelm is to
redirect attention to the five senses in a fixed order — not to analyze what triggered it.

## What Dissociation Does

When a trauma response or acute distress becomes intense enough, attention shifts away from
the present environment and toward the threat the nervous system is reacting to, whether or
not that threat is currently present. The result is a felt sense of unreality or detachment
from the immediate surroundings — a state in which reasoning or reflection is not yet
accessible.

Stabilizing that state has to come before understanding it. Trying to process or make sense of
distress while still dissociated tends to prolong it rather than resolve it.

## The Corrective Technique

**5-4-3-2-1 Grounding** stabilizes attention through a fixed sensory sequence:

| Step | Sense | Task |
| --- | --- | --- |
| 1 | Sight | Name five things you can see |
| 2 | Touch | Name four things you can feel |
| 3 | Hearing | Name three things you can hear |
| 4 | Smell | Name two things you can smell |
| 5 | Taste | Name one thing you can taste |

Each step anchors attention to a verifiable, present-tense detail rather than an internal
narrative. The sequence is deliberately mechanical — it does not require insight or emotional
processing to work, which is what makes it usable in the moment distress is highest.

{{technique:5-4-3-2-1-grounding}}

## Next Steps

Run the full sequence once before attempting to think through what triggered the response.
If distress remains severe or is accompanied by a safety concern, contact a crisis line or
emergency services rather than relying on grounding alone.`,
  },
  {
    name: "Emotion Regulation",
    slug: "emotion-regulation",
    icon: "Gauge",
    description:
      "Techniques that help manage the intensity and expression of emotional responses.",
    heroBody: `A strong emotion becomes a problem when it drives an immediate decision. The
fix is not suppressing the emotion — it's inserting a deliberate pause between feeling it and
acting on it.

## Why Intense Emotion Impairs Judgment

A surge of anger, hurt, or fear activates the same fast, reflexive response system regardless
of whether the situation calls for a reflex. That system is built for speed, not accuracy —
it produces a reaction before the slower, more accurate evaluative system has had time to
weigh in. Decisions made in that window are disproportionately reactive.

## Pausing the Reaction

**The STOPP Skill** is a five-step sequence — Stop, Take a breath, Observe, Pull back, Proceed —
that delays the reflexive reaction long enough for the evaluative system to engage. It does not
ask the emotion to go away; it asks for a five-second delay before acting on it.

{{technique:stopp-skill}}

## Working With the Thought

Once the spike has passed, [Cognitive Defusion](/library/techniques/cognitive-defusion) works on the
thought that came with it. Reframing "I am a failure" as "I'm having the thought that I am a
failure" creates enough distance to observe the thought rather than automatically believe and
act on it.

## Next Steps

Use STOPP at the moment an emotion spikes, before any decision gets made. Use Cognitive
Defusion afterward, once the immediate intensity has dropped, to work through the thought that
triggered it.`,
  },
  {
    name: "Interpersonal Effectiveness",
    slug: "interpersonal-effectiveness",
    icon: "Users",
    description:
      "Techniques for asking for what you need or setting a boundary while keeping the relationship intact.",
    heroBody: `Most difficult conversations fail for one of two opposite reasons: the request
never actually gets made, or it gets made in a way that damages the relationship. A structured
script fixes both at once.

## Why the Default Options Both Fail

Under interpersonal stress, people tend toward one of two patterns, and neither reliably gets
the outcome they want:

- **Staying silent or hinting.** The need goes unmet, and unspoken resentment tends to surface
  somewhere else, later, worse.
- **Escalating or over-explaining.** The request gets buried in justification, or delivered
  with enough heat that the other person responds to the tone instead of the content.

Both patterns come from the same root: no structure for separating the facts, the feeling, and
the ask.

## The Corrective Technique

**DEAR MAN** replaces improvisation with a fixed sequence: Describe the facts objectively,
Express the feeling with an "I" statement, Assert the request or refusal clearly, and Reinforce
the benefit to the other person of agreeing — held together by staying Mindful of the one goal,
Appearing confident, and being willing to Negotiate.

{{technique:dear-man}}

## Next Steps

Draft the script before the actual conversation happens, not during it. Practice saying it out
loud once beforehand — the goal is a request that's both clear and relationship-preserving, not
a perfect outcome every time.`,
  },
  {
    name: "Distress Tolerance",
    slug: "distress-tolerance",
    icon: "LifeBuoy",
    description:
      "Techniques for surviving acute crisis-level distress without making it worse.",
    heroBody: `At crisis-level distress, the immediate goal is not understanding the cause —
it's lowering physiological intensity fast enough that the situation doesn't get worse.

## Why Thought-Based Techniques Fail Here

Most emotion regulation techniques rely on a working evaluative system — the capacity to
observe a thought, weigh evidence, or reframe a belief. Crisis-level distress temporarily
disables that capacity. A technique that assumes it is available will not work at this
intensity, which is why a different, purely physiological approach is needed first.

## The Corrective Technique

**The TIPP Skill** acts directly on the body's stress response through four fast,
non-cognitive levers:

| Letter | Action | Physiological effect |
| --- | --- | --- |
| T | Temperature — cold water on the face | Triggers the dive reflex, rapidly lowering heart rate |
| I | Intense exercise (brief, vigorous) | Burns off stress hormones already in circulation |
| P | Paced breathing (longer exhale than inhale) | Activates the parasympathetic nervous system |
| P | Paired muscle relaxation | Releases physical tension held during acute stress |

Each lever works within minutes because it bypasses cognition entirely — none require the
evaluative system that crisis-level distress temporarily disables.

{{technique:tipp-skill}}

## Next Steps

TIPP is a short-term circuit breaker, not a resolution. Once intensity has measurably dropped,
move to the techniques under Emotion Regulation or Stress & Relaxation to address what remains.
If distress includes a safety concern, contact a crisis line or emergency services immediately.`,
  },
  {
    name: "Self-Criticism & Shame",
    slug: "self-criticism-shame",
    icon: "Heart",
    description:
      "Techniques that address harsh self-judgment and shame with self-compassion.",
    heroBody: `Self-compassion after a mistake produces better outcomes than self-criticism —
including more accountability, not less. Harsh self-judgment feels like responsibility, but it
functions more like shame on repeat.

## Why Self-Criticism Backfires

Self-criticism activates the same threat-response system as an external attack. Under
prolonged threat activation, the nervous system prioritizes defense over learning — which
makes it a poor mechanism for actually changing behavior after a mistake, even though it feels
proportionate to the error.

| Response | Nervous system state | Typical behavioral outcome |
| --- | --- | --- |
| Self-criticism | Threat system engaged | Avoidance, shutdown, repeated error |
| Self-compassion | Threat system soothed | Reflection, willingness to try again |

## The Corrective Technique

**The Self-Compassion Break** is a brief, structured three-part response to a setback:

1. **Mindfulness.** Name the difficulty plainly: "this is a moment of struggle."
2. **Common humanity.** Recognize the difficulty as part of shared human experience, not a
   personal or unique failing.
3. **Self-kindness.** Offer the same tone and words you would offer a friend in the same
   situation.

This is not the same as letting yourself off the hook. It replaces a threat response with a
state in which reflection and correction are actually possible.

{{technique:self-compassion-break}}

## Next Steps

Run the three-part sequence immediately after a self-critical thought arises, before the
thought escalates. Used consistently, self-compassion tends to hold people more accountable
over time than self-criticism does.`,
  },
  {
    name: "Motivation & Ambivalence",
    slug: "motivation-ambivalence",
    icon: "Compass",
    description:
      "Techniques for resolving ambivalence about change and building a concrete path toward a preferred future.",
    heroBody: `Ambivalence about change is not a lack of motivation — it's two real,
competing motivations held at once. The fastest way through it is not persuasion from
the outside, but drawing out the person's own reasons for change that are already there.

## Why "Just Do It" Advice Fails

Telling someone the reasons they should change tends to produce the opposite of the intended
effect: arguing for one side of an ambivalence pushes the person to defend the other side out
loud, which strengthens it. Change that lasts tends to come from reasons the person states
themselves, not reasons supplied by someone else.

- **Ambivalence is normal, not a character flaw.** Wanting two incompatible things at once is
  the expected state before a real change, not a sign the person isn't trying.
- **Argued-for change rarely sticks.** Motivation imposed externally fades once the external
  pressure is removed; motivation the person voices themselves tends to persist.
- **Vague goals stall.** "I should get healthier" rarely converts to action; a specific,
  visualized preferred future does.

## Resolving the Ambivalence

**Decisional Balance & Change Talk** makes the competing motivations explicit — the reasons to
change and the reasons to stay the same, both taken seriously — then asks questions designed to
draw out the person's own "change talk" (their stated reasons, ability, and intent to change)
rather than arguing them into it.

{{technique:decisional-balance-change-talk}}

## Building the Concrete Path

Once ambivalence has genuinely shifted toward change, [Miracle Question & Scaling](/library/techniques/miracle-question-scaling)
shifts from *why* change to *what it would look like* — building a specific, vivid picture of
the preferred future and locating exactly where the person stands on the way there right now.

## Next Steps

If the person is still weighing whether to change at all, start with Decisional Balance. Once
they're leaning toward change but need a concrete direction, move to the Miracle Question.`,
  },
];

export async function seedSchoolsAndAreas() {
  for (const school of SCHOOLS) {
    await prisma.school.upsert({
      where: { name: school.name },
      update: { description: school.description },
      create: school,
    });
  }

  for (const area of AREAS) {
    await prisma.area.upsert({
      where: { name: area.name },
      update: {
        slug: area.slug,
        description: area.description,
        heroBody: area.heroBody,
        icon: area.icon,
      },
      create: area,
    });
  }

  console.log(`Seeded ${SCHOOLS.length} schools, ${AREAS.length} areas.`);
}
