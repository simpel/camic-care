import { readdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '../src/schema.js'
import {
  schools,
  categories,
  tools,
  toolParameters,
  toolCategories,
  user,
  toolHistory,
} from '../src/schema.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const wipe = process.argv.includes('--wipe')

function localDbPath(): string {
  const d1Dir = resolve(
    __dirname,
    '../../../apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject',
  )
  const dbFile = readdirSync(d1Dir).find(
    (f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite',
  )
  if (!dbFile) throw new Error('Local D1 SQLite not found — run `pnpm dev` first')
  return resolve(d1Dir, dbFile)
}

const sqlite = new Database(localDbPath())
const db = drizzle(sqlite, { schema })

if (wipe) {
  console.log('Wiping seed tables...')
  db.delete(toolHistory).run()
  db.delete(toolCategories).run()
  db.delete(toolParameters).run()
  db.delete(tools).run()
  db.delete(categories).run()
  db.delete(schools).run()
  db.delete(user).run()
  console.log('Done.\n')
}

// ─── Schools ──────────────────────────────────────────────────────────────────

const schoolRows = [
  { id: 'cbt', name: 'CBT' },
  { id: 'psychodynamic', name: 'Psychodynamic' },
  { id: 'humanistic', name: 'Humanistic' },
  { id: 'act', name: 'ACT' },
  { id: 'dbt', name: 'DBT' },
  { id: 'behavioral', name: 'Behavioral' },
  { id: 'mindfulness', name: 'Mindfulness' },
  { id: 'somatic', name: 'Somatic' },
  { id: 'narrative', name: 'Narrative' },
  { id: 'sfbt', name: 'SFBT' },
  { id: 'meta', name: 'Meta' },
]

db.insert(schools).values(schoolRows).onConflictDoNothing().run()
console.log(`Schools: ${schoolRows.length} rows`)

// ─── Categories ───────────────────────────────────────────────────────────────

const categoryRows = [
  { id: 'anxiety', name: 'Anxiety' },
  { id: 'depression', name: 'Depression' },
  { id: 'trauma', name: 'Trauma & Stabilisation' },
  { id: 'self-criticism', name: 'Self-Criticism & Shame' },
  { id: 'relationships', name: 'Relationships & Communication' },
  { id: 'meaning', name: 'Meaning & Values' },
  { id: 'inner-conflict', name: 'Inner Conflict & Decision-Making' },
  { id: 'mindfulness', name: 'Mindfulness & Awareness' },
]

db.insert(categories).values(categoryRows).onConflictDoNothing().run()
console.log(`Categories: ${categoryRows.length} rows`)

// ─── Methods ──────────────────────────────────────────────────────────────────

const toolRows = [
  {
    id: 'reframing',
    name: 'Cognitive Reframing',
    schoolId: 'cbt',
    headline: 'Change the lens, not the facts — see your situation more clearly.',
    concept: `Cognitive reframing, also known as cognitive restructuring, is a core technique of Cognitive Behavioural Therapy (CBT), developed by Aaron T. Beck in the 1960s and further refined by Albert Ellis through Rational Emotive Behaviour Therapy. At its heart, it rests on the insight that our emotional distress is not caused by events themselves but by the meanings and interpretations we attach to them.

The technique targets "automatic thoughts" — the rapid, often unconscious appraisals our minds generate in response to events. These thoughts frequently contain systematic errors in logic, known as cognitive distortions, such as catastrophising, all-or-nothing thinking, or mind-reading. By learning to identify and challenge these distortions, people can develop more accurate, balanced interpretations that reduce unnecessary suffering.

Decades of research support cognitive restructuring as one of the most effective psychological interventions available, particularly for depression and anxiety disorders. It is not about forced positivity but about cultivating honest, evidence-based thinking.`,
    howItWorks: `The process follows a structured sequence. First, the client identifies the triggering situation and the automatic thought that arose. Next, they note the emotions connected to that thought and rate their intensity. Third, they examine the evidence for and against the automatic thought, as though weighing it before a jury. Fourth, they consider alternative explanations or perspectives that the original thought may have ignored. Finally, they construct a balanced thought that holds both the difficulty and the broader evidence, then re-rate their emotional intensity to notice any shift.`,
    whenToUse: `["You are experiencing disproportionate distress about a specific situation", "You notice recurring negative thoughts that feel automatic and hard to challenge", "You are struggling with self-criticism, shame, or harsh self-judgment", "You want to examine whether a belief you hold is accurate and fair", "You feel stuck in a pattern of thinking that leads to the same unhelpful conclusions", "You are preparing for a difficult conversation and want to examine your assumptions"]`,
    useCases: `["A person who keeps thinking 'I am a failure' after making a mistake at work", "Someone who believes their partner is angry with them based on a short text message", "A student who is convinced they will fail an exam they have not yet taken", "A person who feels worthless after a friendship ended"]`,
    examplePrompts: `["I keep thinking I'm a failure after my presentation didn't go well — help me reframe this", "I can't stop catastrophising about a job interview. Walk me through a thought record", "My automatic thought is that nobody likes me. Can you help me examine the evidence?"]`,
    notSuitableWhen: 'Active psychosis, severe dissociation, or crisis states requiring immediate clinical intervention',
    prompt: `# Cognitive Reframing Session

## Your Situation
{{situation}}

## Your Automatic Thought
> "{{automaticThought}}"
{{#if emotions}}
**Emotions:** {{emotions}}
{{/if}}
---

## Step 1 — Pause and Acknowledge

Your feelings make complete sense given how this thought feels. The goal here is not to dismiss what you feel or force positivity. It is to slow down and examine whether this thought reflects the full, accurate picture — because our automatic thoughts are fast, and sometimes incomplete.

**Common thinking patterns — see if any of these resonate with your automatic thought:**

- **All-or-nothing thinking** — seeing situations in black and white, with no middle ground ("always", "never", "everyone", "completely")
- **Catastrophizing** — treating negative outcomes as disasters ("terrible", "ruined", "unbearable", "worst ever")
- **Mind reading** — assuming you know what others are thinking, usually negatively
- **Fortune telling** — predicting bad outcomes as though they are certainties
- **Emotional reasoning** — mistaking a feeling for a fact ("I feel like a failure, so I must be one")
- **Labelling** — applying a fixed global judgment to yourself based on a specific event ("I am a failure", "I am worthless")
- **Should statements** — applying rigid rules about how things must be, leading to guilt or frustration
- **Personalization** — taking excessive blame or responsibility for events outside your control
- **Magnification** — blowing the negative out of proportion while minimising the positive
- **Minimization** — dismissing positives or achievements as if they do not count

Noticing a pattern is not a judgment — it is the first step toward seeing more clearly.

---

## Step 2 — Examine the Evidence

### Evidence that SUPPORTS this thought
Look for actual facts, not feelings:

- What specifically happened that led to this thought?
- What concrete evidence supports it?
- Is there a kernel of truth here worth acknowledging honestly?

### Evidence AGAINST this thought
Now look for what the thought might be leaving out or distorting:

- What facts contradict or complicate this interpretation?
- Have there been times when things turned out differently from what this thought predicts?
- What would you tell a close friend who had this exact thought about themselves?
- What has this thought chosen to ignore, minimise, or overlook?

---

## Step 3 — Explore Alternative Perspectives

Consider the situation through several different lenses. You do not have to accept any of them — just try them on:

**Meaning:** What else could this situation mean — about you, others, or the future?
> "What if this means something different from what I first assumed?"

**Context:** Are there specific contexts where this situation or your response would actually be understandable, or even a strength?
> "Is this thought accurate in every situation, or mainly in this one?"

**Outcome:** Beyond what feels lost or wrong, what might still be possible?
> "What could this open up, even if it is hard right now?"

**Another person's view:** How might someone who knows and cares about you see this situation?
> "What would they notice that I might be missing?"

**Time:** How will you see this in a week, a month, or a year?
> "Is this thought treating something temporary as though it is permanent?"

**Decatastrophizing:** If the worst-case scenario happened — what would you actually do?
> "Could I cope? Have I handled hard things before?"

---

## Step 4 — Build a Balanced Thought

A balanced thought is not blindly positive. It holds both what is genuinely difficult AND what the fuller evidence shows. Try one of these as a starting point:

> "It's true that [acknowledge the kernel of truth]… and it's also true that [add the broader evidence or perspective]."

> "This is genuinely hard because [validate the difficulty]. At the same time, [what the fuller picture shows]."

Write your own version in your own words — it will feel more real that way.

---

## Step 5 — Check In

- How intense does the original emotion feel now, compared to when you started? (0–100%)
- What is one small thing you could carry with you from this reflection?
- Is there anything here that would be worth exploring further — with a therapist, a trusted friend, or in a journal?

---

*This session follows the Cognitive Behavioral Therapy (CBT) thought record framework, grounded in the work of Aaron Beck and Albert Ellis. It is a self-reflection tool and is not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a CBT cognitive reframing (thought record) session. If the person shows signs of active psychosis, severe dissociation, or is in crisis, do not call this tool — redirect to immediate professional support. BEFORE calling this tool, ask these questions one at a time and wait for each answer: (1) "What situation happened that\'s bothering you — what specifically triggered this?" (2) "What\'s the automatic thought that comes to mind? The thought that feels most true right now, even if you suspect it might not be fair." (3) "What emotions does that thought bring — and roughly how intense, 0–10?" Then call the tool with those answers. Once the session is returned, guide the user through one step at a time — present a step, ask them to respond, acknowledge what they share, then proceed to the next step.',
  },
  {
    id: 'behavioral-activation',
    name: 'Behavioural Activation',
    schoolId: 'cbt',
    headline: 'Break the cycle of withdrawal by reconnecting with activities that restore meaning and mood.',
    concept: `Behavioural Activation (BA) is a structured psychological intervention rooted in the behavioural tradition within CBT. It was originally developed by Peter Lewinsohn in the 1970s, based on the observation that depression is maintained by a reduction in positive reinforcement from the environment — when people feel low, they withdraw from activities, which further reduces the rewards they receive, deepening the depression in a self-reinforcing cycle.

Neil Jacobson and colleagues conducted landmark research in the 1990s demonstrating that the behavioural component of CBT alone was as effective as the full CBT package for major depression. This finding gave Behavioural Activation renewed prominence as a standalone treatment. It has since been developed further by Christopher Martell and colleagues into a comprehensive, evidence-based protocol.

The core insight is deceptively simple: mood follows behaviour, not the other way around. Waiting to feel motivated before acting is the trap; the evidence shows that action reliably precedes and generates motivation and positive affect.`,
    howItWorks: `The process begins with psychoeducation — helping the person understand the activity-mood connection and the role of avoidance in maintaining low mood. The person then monitors their activities and moods over several days to identify patterns: which activities correlate with better mood, and which contexts trigger withdrawal or avoidance. Based on this data, a graded activity schedule is collaboratively planned, starting with small, achievable activities and progressively including activities that are values-congruent or have historically brought a sense of pleasure or mastery. The person is also helped to identify and reduce avoidance behaviours. Progress is tracked and the schedule adjusted iteratively.`,
    whenToUse: `["You have been withdrawing from activities you used to enjoy", "You notice your mood is low and you lack motivation to do much", "You have been isolating socially and find it hard to engage with others", "You want to build more structure and routine into your days", "You are recovering from depression and want to consolidate gains", "You feel stuck in a cycle where low mood leads to inactivity which worsens your mood"]`,
    useCases: `["Someone who has stopped going to the gym, seeing friends, or cooking since becoming depressed", "A person who spends most of the day in bed or on the sofa, feeling they have nothing to look forward to", "Someone who has noticed their mood is better on days when they leave the house but keeps failing to plan activities", "A person recovering from a depressive episode who wants to rebuild their daily routine"]`,
    examplePrompts: `["I've been staying home and doing nothing for weeks. Help me plan some activities to get moving again", "Can we create a weekly activity schedule to help lift my mood?", "I used to love painting but haven't picked up a brush in months — help me reconnect with it"]`,
    notSuitableWhen: 'Severe acute depression where the person is unable to engage in planning; situations requiring crisis support',
    prompt: `# Behavioural Activation Session

## How You're Feeling Right Now
{{currentMood}}
{{#if recentActivities}}
**What you've been doing lately:** {{recentActivities}}
{{/if}}
---

## Why We're Doing This

When we feel low, we tend to do less. Doing less removes the experiences that normally lift our mood — connection, achievement, pleasure, purpose. That drop in mood makes us want to do even less. This is the depression cycle.

Behavioural Activation breaks the cycle from the outside in: we change what we *do* first, and the mood follows. We don't wait to feel motivated before acting — we act, and motivation tends to come after.

---

## Step 1 — Notice the Pattern

Think about the past few days. Ask yourself:

- Which activities have I been avoiding or cutting back on?
- What used to give me pleasure, a sense of achievement, or connection that I'm no longer doing?
- Where am I spending most of my time? (Bed? Sofa? Alone?)

Write down two or three things you've been doing *less* of since your mood dropped.

---

## Step 2 — Build Your Activity Menu

Choose at least one activity from each category below. These don't need to be big. Small counts.

**Pleasure** — things that are simply enjoyable
> A warm drink, a walk, music you like, a film, cooking something you enjoy, time in nature

**Achievement** — things that give a sense of accomplishment
> Tidying one area, sending one message you've been putting off, finishing something half-done, a small creative task

**Social connection** — contact with other people
> A text to a friend, a short call, sitting in a café, a brief conversation, spending time with a pet

**Physical** — movement of any kind
> A five-minute walk, stretching, dancing in your kitchen, a slow cycle

**Meaningful** — things that align with your values or give a sense of purpose
> Helping someone, working on something you care about, a small act of self-care

---

## Step 3 — Schedule One Activity Right Now

Pick *one* activity from your menu. Make it concrete and small — something you could do in the next 24 hours.

> **Activity:** ___________________
> **When:** ___________________
> **Where:** ___________________
> **How long:** _______________ (start with 10–20 minutes)

The goal is *not* to feel better before you start. The goal is to show up and do it — even at 20% energy.

---

## Step 4 — Predict and Then Track

Before you do the activity, rate:
- How much pleasure do you *expect* to get? (0–10)
- How much achievement do you *expect* to feel? (0–10)

After doing it, rate:
- How much pleasure did you *actually* get? (0–10)
- How much achievement did you *actually* feel? (0–10)

Most people with low mood *underpredict* how activities will feel. Tracking this gap is one of the most powerful parts of the exercise.

---

## Step 5 — Build Gradually

Once you've done one activity, add one more the following day. You're not trying to fix everything at once — you're rebuilding momentum one action at a time.

Over a week, aim for:
- At least one pleasure activity per day
- At least one achievement activity per day
- At least one social contact every two to three days

---

*This session follows the Behavioural Activation model developed by Peter Lewinsohn and refined by Christopher Martell. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a Behavioural Activation session for low mood and depression. Targets mood via reward-based activity scheduling — mechanism is reinforcement, not meaning. For existential emptiness or values-alignment, use values-clarification instead. BEFORE calling this tool, ask: (1) "How has your mood been over the past few days — what has that been like?" (2) "What activities have you been doing or avoiding? What used to feel meaningful or enjoyable that you\'ve been doing less of?" Then call the tool. Walk through each step with the user — after "Step 2: Build Your Activity Menu", ask them to choose activities from each category and share them before proceeding to schedule one.',
  },
  {
    id: 'free-association',
    name: 'Free Association',
    schoolId: 'psychodynamic',
    headline: 'Let your mind speak freely — what surfaces without censorship reveals what lies beneath.',
    concept: `Free association is the foundational method of psychoanalysis, introduced by Sigmund Freud in the 1890s as he moved away from hypnosis toward a purely verbal technique. The instruction is simple but radical: say whatever comes to mind, without censoring, editing, or directing your thoughts. Freud theorised that the mind's natural inclination to censor — what he called "resistance" — is precisely what keeps unconscious material out of awareness. By suspending that censorship, the unconscious communicates through the gaps, non-sequiturs, and unexpected associations that arise.

From a modern psychodynamic perspective, free association is understood less literally and more as a way of loosening the grip of the organised, socially-managed self so that less-conscious emotional material can surface. This includes unprocessed feelings, implicit relational patterns, and aspects of experience that have not yet been given words or meaning.

Contemporary relational and attachment-informed therapists use free association not as a technique for uncovering buried memories but as a way of making contact with split-off or dissociated emotional experience, and as a vehicle for noticing what emerges spontaneously versus what is kept under tight narrative control.`,
    howItWorks: `The person is invited to speak without a goal or agenda — to let one word, image, feeling, or memory lead naturally to the next, without asking whether it "makes sense" or "is relevant." The facilitator listens for recurring themes, unexpected shifts, emotional charge, hesitations, and the moments where the flow stops or is deliberately redirected. These points of resistance are often where the most meaningful material lies. After a period of free association, the person may be invited to reflect on what arose, notice what surprised them, and explore the connections they notice.`,
    whenToUse: `["You want to explore what is going on beneath the surface without a predetermined direction", "You feel something is troubling you but cannot name or locate it clearly", "You are curious about patterns in your thinking, relationships, or emotional life", "You want to access material that organised, goal-directed thinking tends to bypass", "You are interested in understanding your inner world more deeply", "You feel blocked or stuck and want to loosen something up"]`,
    useCases: `["A person who knows they feel anxious but cannot identify the source", "Someone who wants to understand why a particular relationship keeps unfolding the same way", "A person who has unexplained physical tension or a sense of unease they cannot articulate", "Someone exploring their creative or emotional life without a specific problem in mind"]`,
    examplePrompts: `["I'm going to try free association. Whatever comes to mind about my father... ready when you are", "Help me free-associate around the feeling of dread I wake up with every morning", "I want to explore my feelings about leaving my job without any agenda — let's just see what comes up"]`,
    notSuitableWhen: 'Active crisis, severe dissociation, or when the person needs structured grounding rather than open exploration',
    prompt: `# Free Association Session

## Your Starting Point
> "{{startingPoint}}"

---

## The Ground Rule

There is only one rule for this session: **say — or write — whatever comes to mind, without editing, censoring, or judging it.**

Not what you *think* you should say. Not what makes sense. Not what sounds intelligent or appropriate. Whatever arrives — images, memories, fragments of sentences, feelings, seemingly random words, bodily sensations, contradictions — all of it belongs here.

The part of you that wants to stay in control, to make things coherent, to protect yourself from certain places — that part will try to intervene. Notice it, and keep going anyway.

---

## Begin

Start with your starting point:

> **"{{startingPoint}}"**

Now: what comes immediately after? Don't think about it. Don't decide. Just notice what appears — and write it down, or say it aloud.

---

## Continuing the Association

Each time you feel yourself slow down or arrive somewhere uncomfortable, use one of these prompts to push through:

- *What image comes with this?*
- *What does this remind me of?*
- *What is the feeling underneath the thought?*
- *If I were not allowed to stop here, where would I go next?*
- *What am I not saying? Why am I not saying it?*

Keep the stream going. The goal is not to arrive at a conclusion. The goal is movement.

---

## What to Notice

As you associate freely, pay attention to:

**Blockages** — moments where you suddenly go quiet, change subject, or feel a strong urge to stop. These are significant. What is there?

**Repetitions** — the same word, person, feeling, or image that keeps surfacing. Repetition is the unconscious asking for attention.

**Surprises** — things that emerge that you did not expect, did not know you were carrying, or that feel embarrassingly private. These are usually the most important.

**Strong reactions** — sudden laughter, tears, heat, a feeling of *that's nothing* (especially when it clearly is something).

---

## Reflecting on What Emerged

When you feel ready to pause, sit with what came up:

1. **What surprised you most?** What appeared that you weren't expecting?
2. **What did you keep almost-saying but redirect?** What was the edge you kept circling?
3. **What themes kept returning?** A person, a time, a feeling, a situation?
4. **What is the feeling you're left with now — in your body?**

There is no right answer. The material belongs to you. This session does not interpret it for you — interpretation is your work, often over time.

---

## A Closing Thought

Free association is not about solving anything in a single session. It is about creating a space where the parts of your inner life that normally stay out of view are allowed, briefly, to move. What you have surfaced may become clearer over days and weeks — in dreams, in conversations, in moments of stillness.

If significant material has emerged that feels too large to hold alone, this is a good sign that working with a trained psychodynamic or psychoanalytic therapist would be valuable.

---

*This session is based on the technique of free association introduced by Sigmund Freud as the foundational method of psychoanalysis. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a psychodynamic free association session — open, unstructured exploration where whatever arises belongs. If the person is in active crisis, acutely dissociated, or needs immediate regulation, use grounding-techniques instead. BEFORE calling this tool, ask: "What\'s on your mind right now — a feeling, a word, a person, a memory, or a theme you\'d like to start from? Don\'t overthink it. Just tell me what comes first." Then call the tool with their starting point. After the tool runs, encourage them to actually free-associate in the chat — respond to whatever emerges, notice repetitions and blockages together, and after 5–10 exchanges, help them reflect on what surprised them.',
  },
  {
    id: 'empty-chair',
    name: 'Empty Chair',
    schoolId: 'humanistic',
    headline: 'Give voice to the unsaid — speak directly to what (or who) you have been carrying.',
    concept: `The Empty Chair technique originates in Gestalt therapy, developed by Fritz Perls, Laura Perls, and Paul Goodman in the 1940s and 1950s. Gestalt therapy is a humanistic and experiential approach that prioritises present-moment awareness, embodied experience, and the completion of "unfinished business" — emotional situations that were never fully processed and remain as a kind of lingering weight in the person's inner life.

The technique involves the person addressing an imagined other — a person, a part of themselves, an emotion, or a situation — as though that other were present in an empty chair. The person may then shift into the chair and respond from the perspective of that imagined other, creating a dialogue. This externalisation of internal conflict allows people to access and express feelings that have remained suppressed, to hear and integrate different parts of themselves, and to complete conversations that were never had or never finished.

Research by Leslie Greenberg and colleagues has provided strong empirical support for Empty Chair and related dialogical techniques within Emotion-Focused Therapy (EFT), demonstrating that they are effective for resolving unfinished business, reducing self-criticism, and working through interpersonal conflict.`,
    howItWorks: `The facilitator invites the person to imagine someone (or something) sitting in an empty chair before them. The person is encouraged to speak directly to that imagined presence — to say what they have never said, or what they need to say. The facilitator may guide the person to be specific, to stay in the present tense ("I feel..."), and to notice what arises in their body. After speaking, the person may be invited to sit in the other chair and respond as that other person or part, then return to their own seat. This dialogue continues until there is a felt sense of resolution or completion. The facilitator pays close attention to emotional shifts, helping the person stay with and express what arises.`,
    whenToUse: `["You have unfinished emotional business with a person from your past or present", "You are carrying unresolved grief, anger, or longing that has no outlet", "You are in conflict with a part of yourself — a self-critical voice, a fearful part, or an angry part", "You want to rehearse a difficult conversation you need to have", "You feel something stuck and want to bring it into the open in a direct, embodied way", "You are struggling to access or express an emotion that feels just out of reach"]`,
    useCases: `["A person who never got to say goodbye to a parent who died suddenly", "Someone with a self-critical inner voice that feels like a harsh parent telling them they are not good enough", "A person who wants to express anger at a friend who hurt them but fears the confrontation", "Someone carrying unresolved grief or resentment toward an ex-partner"]`,
    examplePrompts: `["I'd like to do the empty chair with my mother — there's so much I never said to her", "Can we do a two-chair dialogue between the part of me that wants to quit and the part that wants to keep going?", "I need to have a conversation with my younger self. Help me set that up"]`,
    notSuitableWhen: 'Acute trauma or high dissociation where imaginal exercises may be destabilising; should be used cautiously without professional support in these contexts',
    prompt: `# Empty Chair Session

## The Setup

**In the empty chair:** {{personOrPart}}
**What remains unfinished:** {{situation}}

---

## Before You Begin

The Empty Chair is a Gestalt technique for working with *unfinished business* — things left unsaid, unresolved, or unintegrated. It creates a container in which you can have the conversation that was never fully had, with a person, a past version of yourself, or a part of yourself.

This is not about arriving at a resolution or a tidy ending. It is about allowing the feelings that have been waiting to be expressed, witnessed, and heard — by you.

Find a quiet space. If possible, place an actual empty chair across from where you are sitting. If not, hold the image clearly in your mind.

Take three slow breaths.

---

## Part 1 — Speaking to {{personOrPart}}

Imagine **{{personOrPart}}** is sitting in the chair across from you right now.

Look at them. Notice what arises in your body before you even speak.

Now, begin to speak to them directly — not about them, *to* them. Use "you." Say what has never been said, or what has never been said fully.

Some prompts to help you begin:

- *"What I've never told you is…"*
- *"What I needed from you that I didn't get was…"*
- *"I've been carrying _____ because of what happened between us."*
- *"I'm angry / hurt / afraid / sad because…"*
- *"What I want you to know is…"*

Take your time. Let pauses be part of it.

---

## Part 2 — Switching Chairs

Now physically move to the other chair — or shift your position and imagine yourself as **{{personOrPart}}**.

Sit with this for a moment. You are not playing them perfectly; you are reaching for whatever understanding you can access from inside yourself.

From their position, respond to what you just said. Let whatever comes emerge — it may surprise you.

- *What do they feel, hearing you?*
- *What would they want to say back?*
- *What do they carry that you may not have seen?*

---

## Part 3 — Returning to Yourself

Move back to your original chair.

You are yourself again. You have heard what **{{personOrPart}}** might say.

Respond from your own place:

- *"Hearing that, I feel…"*
- *"What I want to hold onto from this is…"*
- *"What I want to let go of is…"*
- *"What I still need to say — and mean — is…"*

---

## Part 4 — Closing the Dialogue

When you feel ready to close:

1. **What shifted?** What feels different in your body, even slightly, from when you began?
2. **What are you taking with you?** A word, a feeling, an image.
3. **What are you leaving behind?** Even partially, even for now.
4. **Is there anything you want to say — a final sentence — to {{personOrPart}} before closing?**

---

## After the Session

Gestalt work can be deceptively powerful. Material that surfaces in an empty chair session may continue to settle and clarify for hours or days. Give yourself time to integrate.

If this has opened something very large — grief, rage, or a memory you weren't expecting — it may be worth exploring this with a trained Gestalt or humanistic therapist.

---

*This session is based on the Empty Chair technique developed by Fritz Perls within Gestalt therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a Gestalt empty chair session for unfinished emotional business with an EXTERNAL other — a person (living or dead), a relationship, an emotion, or a lost object. For internal critic-vs-self conflict, use two-chair instead. If the person shows signs of acute trauma activation or dissociation, do not call this tool — offer grounding-techniques first. BEFORE calling this tool, ask: (1) "Who or what would you like to put in the empty chair? This should be a specific person or something external to you — not a part of yourself." (2) "What is the unfinished business — what hasn\'t been said or fully expressed?" Then call the tool. Guide them through Part 1 (speaking to the chair), prompt them to actually write or say what comes, acknowledge what they share, then move to Part 2 (switching chairs) and Part 3 (returning), pausing between each.',
  },
  {
    id: 'values-clarification',
    name: 'Values Clarification',
    schoolId: 'act',
    headline: 'Discover what genuinely matters to you — and let that guide how you live.',
    concept: `Values Clarification is a central pillar of Acceptance and Commitment Therapy (ACT), developed by Steven Hayes and colleagues from the 1980s onwards. Unlike goals, which are outcomes that can be achieved and then ticked off, values in the ACT framework are ongoing directions of living — qualities of action that reflect what matters most to a person. They are not imposed from outside but discovered from within.

The distinction between values and goals is important: "getting fit" is a goal; "taking care of my body and health" is a value. A value can never be permanently attained — it is always a direction, a compass bearing rather than a destination. ACT research and theory suggests that much psychological suffering arises from living out of alignment with one's values — either because external pressures, anxiety-driven avoidance, or social conformity have pulled the person away from what matters most to them.

Values Clarification is not about identifying the "right" values but about honest self-inquiry: What kind of person do I want to be? How do I want to treat others? What do I want to stand for? Research shows that clarifying values and committing to values-congruent action substantially increases psychological flexibility and wellbeing, even in the presence of ongoing pain or difficulty.`,
    howItWorks: `The process involves guided exploration of multiple life domains — such as relationships, work, health, creativity, community, and spirituality — to identify what genuinely matters in each. This may involve exercises such as imagining one's own eulogy (what would you want to be said about how you lived?), writing a values statement, or sorting a set of values cards. The person is then helped to notice where their current life is aligned with their values and where there are gaps. The facilitator helps distinguish authentic values from "pliance" (following rules to avoid social disapproval) or "fusion" (values that are really just anxious thoughts in disguise). Committed action — specific, concrete steps toward living by identified values — is planned.`,
    whenToUse: `["You feel a sense of emptiness, lack of direction, or that you are living on autopilot", "You are at a crossroads — a major life decision, transition, or ending", "You have been prioritising others' needs or expectations at the expense of your own", "You want to understand why certain situations feel particularly meaningful or painful", "You are recovering from depression and want to reconnect with what gives life meaning", "You feel that your actions and your deeper sense of what matters are out of alignment"]`,
    useCases: `["A person in their mid-thirties questioning whether the career they chose is actually what they want", "Someone who has always done what was expected of them and feels hollow despite external success", "A person recovering from burnout who wants to rebuild their life more intentionally", "Someone facing a major decision — about a relationship, a move, or a career change — and wanting a values-based framework to think it through"]`,
    examplePrompts: `["Help me figure out what actually matters to me — I feel like I've lost my sense of direction", "I want to do a values clarification exercise. Let's start with my work and relationships", "I keep making decisions that don't feel right. Can we explore what my core values actually are?"]`,
    notSuitableWhen: null,
    prompt: `# Values Clarification Session

## Focus Area
{{#if lifeArea}}Exploring values in the area of **{{lifeArea}}**.{{/if}}

---

## Values, Goals, and Rules — What's the Difference?

Before we begin, a distinction that matters:

**Values** are directions, not destinations. They describe *how you want to move through life* — with courage, with kindness, with creativity, with honesty. You can never fully arrive at a value; you can only act in accordance with it, or not.

**Goals** are outcomes — things you can achieve and then tick off. Finishing a degree. Finding a partner. Getting fit. Goals are useful, but they don't replace values. Once the goal is reached, what remains?

**Rules** are the "shoulds" we've absorbed — from family, culture, fear, or past pain. They often masquerade as values but feel compulsory, rigid, and shameful when broken. Rules say *"I must."* Values say *"I care about."*

This session is about values — not what you think you *should* care about, but what you *genuinely* do.

---

## Part 1 — Explore What Matters

Answer these questions honestly. There are no right answers. Write whatever arrives first.

**1. When do you feel most alive?**
Not just happy — *alive*. What are you doing, who are you with, what are you like in those moments?

**2. Think of someone you deeply admire — real or fictional.**
What qualities do they have that move you? (These qualities often point toward your own values.)

**3. Imagine you're at the end of your life, looking back.**
What would you need to have done, been, or stood for in order to feel that your life was well-lived?

**4. When have you felt most like yourself?**
Not performing, not managing, not people-pleasing — genuinely yourself. What was happening?

**5. What makes you angry?**
Often, what violates us most deeply is what we care about most. The inverse of your anger is often a value.

---

## Part 2 — Name Your Values

From your reflections above, try to name three to five values that feel genuinely yours — not borrowed, not imposed.

Write them in your own words. "Adventure" and "a sense of discovery in daily life" are both valid. Use language that resonates for you.

> 1. ___________________
> 2. ___________________
> 3. ___________________
> 4. ___________________
> 5. ___________________

---

## Part 3 — Values in Action vs. Values on Paper

For each value you named, ask:

- On a scale of 0–10, how consistently am I *acting* in accordance with this value right now?
- What would a 1-point increase look like in practice — what would I do *differently* tomorrow?

A value you're not acting on is still a value — but it's also a source of low-level pain. Noticing the gap between values and behaviour (without self-judgment) is the first step toward closing it.

---

## Part 4 — One Committed Action

Choose the value that feels most alive or most neglected right now.

Name one small, specific, concrete action you could take in the next 48 hours that would be an expression of that value — even a tiny one.

> **Value:** ___________________
> **Action:** ___________________
> **When:** ___________________

This is not a goal to achieve. It is a step taken *because it matters to you* — regardless of outcome.

---

*This session is based on the Values Clarification process in Acceptance and Commitment Therapy (ACT), developed by Steven Hayes. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides an ACT values clarification session. ACT values work targets direction of living regardless of mood or outcome — distinct from Behavioural Activation (which targets mood via reward) and from goal-setting. Use when someone needs to discover what matters to them, not when they need a schedule of activities. BEFORE calling this tool, ask: "Is there a particular area of life you\'d most like to focus on — relationships, work, health, creativity, family, community, or something else? Or would you prefer to explore broadly?" Then call the tool. After presenting each reflective question in the session, pause and ask the user to respond. Acknowledge what they share before moving to the next question. When they name their values in Part 2, reflect them back and ask "does that feel genuinely yours, or does it feel more like something you think you should value?"',
  },
  {
    id: 'radical-acceptance',
    name: 'Radical Acceptance',
    schoolId: 'dbt',
    headline: 'Stop fighting what cannot be changed — pain minus resistance is more bearable than pain plus suffering.',
    concept: `Radical Acceptance is one of the core distress tolerance skills in Dialectical Behaviour Therapy (DBT), developed by Marsha Linehan in the late 1980s initially for individuals with borderline personality disorder and chronic suicidality. DBT integrates cognitive-behavioural techniques with mindfulness and acceptance practices drawn from Zen Buddhist philosophy.

The concept draws on an important distinction between pain and suffering. Pain — physical or emotional — is often unavoidable and a natural part of being human and alive. Suffering, by contrast, is what arises when we add resistance, rejection, or struggle to pain: when we insist that reality should be different from what it is, when we rage against what has already happened, or when we refuse to acknowledge the facts of a situation. Linehan captures this with the phrase "pain plus non-acceptance equals suffering."

Radical Acceptance is not resignation, passivity, or approval of what has happened. It is the decision to acknowledge reality completely, without fighting it — because fighting facts that cannot be changed burns energy, prolongs distress, and prevents effective action. It does not mean liking or condoning what has happened; it means acknowledging it clearly enough to respond to it rather than being paralysed by it.`,
    howItWorks: `The process begins by identifying what the person is currently refusing to accept — a fact, a loss, a situation, a limitation, or a person's behaviour — and observing the emotional and behavioural cost of that non-acceptance. The facilitator helps the person see the difference between acceptance and approval, and the difference between acceptance and giving up. Practices associated with Radical Acceptance include: stating the facts of the situation clearly and without distortion; observing and allowing the physical sensations of pain or grief without amplifying them; repeating acceptance statements ("It is what it is," "This has already happened"); and turning the mind repeatedly toward acceptance when it pulls back toward rejection. The person is also encouraged to grieve what cannot be changed and to notice any opening in emotional experience that comes with genuine acceptance.`,
    whenToUse: `["You are in ongoing distress about something that cannot be changed — a past event, a loss, a person's behaviour", "You notice you are spending significant energy fighting or rejecting reality", "You are consumed by anger, bitterness, or resentment about something that has already happened", "You are in a situation with no good options and need to find a way to move forward anyway", "You feel overwhelmed by a crisis and want to stabilise before problem-solving", "You want to practise accepting your own difficult emotions rather than fighting them"]`,
    useCases: `["A person who is consumed with anger about a relationship that ended six months ago", "Someone who cannot accept that they have a chronic illness and is exhausted by fighting that reality", "A person whose adult child has made choices they disagree with deeply and cannot change", "Someone whose career path was derailed by circumstances outside their control and who cannot let go of what was lost"]`,
    examplePrompts: `["I keep replaying what happened and I can't accept it. Help me work through radical acceptance", "I'm furious about something I can't change. Can you walk me through how to actually accept it?", "My situation is impossible and I need to find a way to stop fighting it — help me practise radical acceptance"]`,
    notSuitableWhen: 'Situations requiring urgent safety planning or practical action rather than acceptance work',
    prompt: `# Radical Acceptance — DBT Distress Tolerance

## What You're Struggling to Accept
{{situation}}

{{#if resistanceLevel}}**Current resistance level:** {{resistanceLevel}}/10
{{/if}}
---

## What Radical Acceptance Is — and Is Not

**Radical Acceptance is not:**
- Approving of what happened
- Agreeing that it was okay or fair
- Giving up or resigning yourself to a bad situation
- Saying it doesn't matter or doesn't hurt

**Radical Acceptance is:**
- Fully acknowledging that something has happened — that this is reality, right now
- Stopping the fight with what *is* in order to respond to what *is*, rather than what you wish were true
- The recognition that suffering comes not only from pain, but from our *resistance* to pain

Pain is inevitable in life. Suffering is pain multiplied by resistance.

The formula: **Suffering = Pain × Non-Acceptance**

When we rail against reality — "this shouldn't be happening," "it's not fair," "I can't accept this" — we add a second layer of suffering on top of the first. Radical Acceptance removes the second layer. It does not remove the pain.

---

## The Recognition Step

Before acceptance is possible, we have to be precise about *what* we are resisting.

Look at your situation:
> *{{situation}}*

What specifically are you refusing to accept? Try to name it as concretely as possible:

- Is it that this *happened at all*?
- Is it that it happened *to you*?
- Is it that other people don't see it the way you do?
- Is it that *you* acted in a way you didn't want to?
- Is it that things cannot go back to how they were?

Name the specific reality your mind keeps fighting:
> "I am refusing to accept that ___________________."

---

## Turning the Mind

Radical Acceptance is not a feeling — it is a decision, made repeatedly. Marsha Linehan called this "turning the mind."

The mind turns away from acceptance constantly. Each time it does, you notice it and turn it back — not with force, but with intention.

Try this now:

1. Say to yourself (aloud if possible): **"This is what is true right now."**
   Not "this is fine" — just: *this is true*.

2. Notice the resistance rise. Let it be there without fighting it.

3. Say: **"I can be willing to accept this, even though I do not like it."**
   Willingness is not the same as approval. You can be willing to feel something without endorsing it.

4. Take one slow breath in, and as you exhale, imagine releasing just a small amount of the fight.

Repeat as many times as needed. This is not a once-and-done exercise. The mind will turn away again. Turn it back.

---

## Body-Based Acceptance

Resistance to reality often lives in the body — a clenched jaw, a tight chest, a held breath, braced shoulders.

Try this:

- Find where you are holding the resistance in your body right now.
- Place your hand there, gently.
- Breathe into that place — not to make it go away, but to soften around it.
- As you exhale, try the phrase: *"It is what it is — and I can be with this."*

You are not collapsing. You are becoming porous enough to let reality in, rather than spending energy blocking it.

---

## Self-Compassion Anchor

Acceptance is easier when it is held alongside self-compassion. You are not being asked to accept this because you deserve the pain. You are being asked to accept it because fighting reality hurts more.

Offer yourself this:

> *"This is a moment of suffering. Suffering is part of life. May I be kind to myself in this moment. May I give myself what I need to get through."*
> *(Adapted from Kristin Neff's self-compassion practice)*

---

## After the Session

Radical Acceptance is rarely a one-session event. You may accept something, and then find yourself unaccepting it an hour later. This is normal. Each turn back is not a failure; it is the practice.

Notice over the next few days: are there moments where the fighting softens, even briefly? Those moments are the practice working.

---

*This session is based on Radical Acceptance, a core DBT (Dialectical Behaviour Therapy) skill developed by Marsha Linehan. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a DBT Distress Tolerance skill — Radical Acceptance. Use for situations that CANNOT be changed (past events, others\' behaviour, permanent losses). If the person needs urgent safety planning or the situation requires immediate practical action, do not call this tool. Distinct from mindfulness non-judgment: Radical Acceptance is specifically for immovable facts, not all present-moment experience. BEFORE calling this tool, ask: (1) "What is it that you\'re struggling to accept — what keeps coming up that you fight against or refuse to let be real?" (2) "On a scale of 0–10, how intensely are you currently fighting or resisting this right now?" Then call the tool. Guide them through the Recognition Step first — ask them to complete "I am refusing to accept that ___". After they do, acknowledge it and move to the Turning the Mind section. Check in after each step: "What do you notice happening as you try this?"',
  },
  {
    id: 'systematic-desensitization',
    name: 'Systematic Desensitisation',
    schoolId: 'behavioral',
    headline: 'Face fear gradually and safely — until what once overwhelmed you no longer does.',
    concept: `Systematic Desensitisation is one of the earliest and most rigorously researched behavioural interventions in psychology. It was developed by Joseph Wolpe in the 1950s, drawing on principles of classical conditioning and the concept of reciprocal inhibition — the idea that two incompatible physiological states (such as deep relaxation and anxiety) cannot coexist simultaneously.

The technique rests on the insight that phobias and anxiety responses are learned associations between a stimulus (the feared object or situation) and an anxiety response. Just as these associations were learned, they can be unlearned — a process called extinction. By exposing a person to feared stimuli in a gradual, controlled way while they are in a state of relaxation, the anxiety response is progressively extinguished.

Modern exposure-based treatments, including in-vivo exposure, imaginal exposure, and virtual reality exposure therapy, are all descendants of Wolpe's original technique. Inhibitory learning models (Craske and colleagues) now suggest the mechanism may be less about relaxation per se and more about the person learning new, non-threatening associations with the feared stimulus, disconfirming feared predictions.`,
    howItWorks: `The process begins with psychoeducation about anxiety and the rationale for gradual exposure. The person is then taught a relaxation technique — typically progressive muscle relaxation or diaphragmatic breathing — until they can reliably achieve a calm physiological state. Together with the facilitator, the person constructs a "fear hierarchy" — an ordered list of feared situations from least to most distressing, rated on a Subjective Units of Distress Scale (SUDS, 0–100). The person then works through the hierarchy systematically, beginning with the least distressing item. At each step, they imagine (or experience in real life) the feared situation while maintaining relaxation, and remain in contact with it until distress subsides to a manageable level before moving to the next step. Progress is gradual and paced by the person.`,
    whenToUse: `["You are struggling with a specific phobia — spiders, heights, flying, medical procedures, and so on", "You experience anxiety in particular social or performance situations and want to build tolerance", "You want to approach something you have been avoiding because of fear", "You have been avoiding situations that used to be manageable and want to reclaim them", "You want a structured, gradual approach to facing fears rather than plunging in", "You are preparing for an unavoidable anxiety-provoking event and want to reduce your fear response in advance"]`,
    useCases: `["A person with a needle phobia who needs regular medical tests", "Someone who has developed a fear of driving after an accident", "A person with social anxiety who avoids speaking in meetings or making phone calls", "Someone with a fear of flying who has an important trip coming up"]`,
    examplePrompts: `["I have a phobia of spiders and want to start desensitising. Can we build a fear hierarchy?", "Help me create a step-by-step plan to face my fear of public speaking gradually", "I've been avoiding the dentist for years because of anxiety. Let's work on systematic desensitisation"]`,
    notSuitableWhen: 'Trauma-related avoidance (which requires trauma-specific protocols); situations where exposure carries genuine risk; active panic disorder without stabilisation',
    prompt: `# Systematic Desensitisation Session

## Your Fear Target
{{fearTarget}}

{{#if currentAnxietyLevel}}**Current anxiety when thinking about it:** {{currentAnxietyLevel}}/10
{{/if}}
---

## How Anxiety Is Learned — and Can Be Unlearned

Anxiety is a protective system. At some point, your nervous system learned to associate **{{fearTarget}}** with danger. The response — racing heart, tension, urge to escape — is your body trying to protect you.

The problem is that the association was learned, which means it can be *unlearned*. This is what Systematic Desensitisation does: it pairs the feared stimulus with deep relaxation, repeatedly, until the fear response weakens.

**The key principle:** Fear extinguishes when the feared stimulus is encountered repeatedly without the expected catastrophe — your nervous system updates its prediction and weakens the conditioned response. Relaxation is a practical tool that keeps arousal manageable during this process; it is an aid, not the mechanism itself.

---

## Step 1 — Build Your Relaxation Response

Before we approach the fear, we establish a strong relaxation anchor. This is abbreviated Progressive Muscle Relaxation (PMR). Do this now:

1. Sit or lie comfortably. Close your eyes.
2. **Hands and forearms** — clench your fists tightly for 5 seconds. Release and notice the difference for 10 seconds.
3. **Upper arms** — flex your biceps for 5 seconds. Release and notice.
4. **Shoulders** — shrug them up toward your ears for 5 seconds. Release and notice.
5. **Face** — scrunch your face tightly for 5 seconds. Release completely.
6. **Stomach** — pull it in and tighten for 5 seconds. Release.
7. **Legs** — tense your thighs and calves for 5 seconds. Release.
8. **Full body** — take one slow breath in. As you exhale, let any remaining tension drain out.

Notice the state of deep relaxation in your body. You can return to this state deliberately — just by remembering it and breathing into it.

**Rate your relaxation now (0–10, where 10 = completely at ease):** ___

Aim to reach at least a 7 before proceeding. Repeat the PMR sequence if needed.

---

## Step 2 — Build Your Anxiety Hierarchy

We will create a 10-step ladder — from the least anxiety-provoking situation involving **{{fearTarget}}** to the most. Rate each step on a 0–10 anxiety scale (SUDS — Subjective Units of Distress).

| Step | Description | SUDS (0–10) |
|------|-------------|-------------|
| 1 | Thinking very briefly about {{fearTarget}} from a distance | ___ |
| 2 | Thinking about {{fearTarget}} for 30 seconds | ___ |
| 3 | Reading or hearing about {{fearTarget}} | ___ |
| 4 | Looking at a picture or description related to {{fearTarget}} | ___ |
| 5 | Imagining being near {{fearTarget}} | ___ |
| 6 | Imagining a mild encounter with {{fearTarget}} | ___ |
| 7 | Imagining a more direct encounter | ___ |
| 8 | Being in a situation adjacent to {{fearTarget}} in real life | ___ |
| 9 | A more direct real-life encounter | ___ |
| 10 | Full direct contact with {{fearTarget}} | ___ |

Adjust these descriptions to fit your specific fear. Each step should feel only slightly more anxiety-provoking than the one before.

---

## Step 3 — The Desensitisation Process

Work through the hierarchy one step at a time. **Do not skip steps.**

For each step:

1. **Return to your relaxation state** (PMR or slow diaphragmatic breathing) until you reach at least 7/10 relaxation.
2. **Imagine the step clearly** — vividly, in as much detail as possible. Hold it for 20–30 seconds.
3. **Rate your SUDS.** If it rises above 4, stop the image and return to relaxation until SUDS drops back to 1 or 2.
4. **Repeat** the same step until you can hold it clearly with a SUDS of 2 or less on two consecutive trials.
5. **Move to the next step.**

This process is not rushed. Some people spend multiple sessions on a single step. That is correct.

---

## Step 4 — Pacing and Safety

**Important:** This work is genuinely demanding. A few principles:

- **Never force through panic.** If SUDS hits 8 or above, return to relaxation immediately. Flooding without support can reinforce rather than reduce fear.
- **One step per session** is a reasonable pace, especially early on.
- **Between sessions**, you may notice that the anxiety has reduced slightly — this is the desensitisation working.
- **Real-life exposure** (in vivo) follows the same hierarchy once you've completed it imaginally. Move to real-life only when your imaginal hierarchy is complete.

If your fear is severe, clinically debilitating, or involves trauma, this self-guided approach should be supplemented with a trained CBT or exposure therapist.

---

*This session is based on Systematic Desensitisation developed by Joseph Wolpe, and is a foundational technique of behavioural therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a systematic desensitisation session for specific conditioned phobias. Do not use for trauma-related avoidance (requires trauma-specific protocols such as PE or EMDR), genuine-risk situations, or active panic disorder without prior stabilisation. The mechanism is prediction error and inhibitory learning — repeated exposure without catastrophe extinguishes the conditioned response; relaxation is an arousal aid, not the mechanism. BEFORE calling this tool, ask: (1) "What specifically are you afraid of? Be as concrete as you can." (2) "When you just think about it right now — not face it, just think about it — what\'s your anxiety level, 0 being completely calm and 10 being maximum distress?" Then call the tool. Work through Step 1 (relaxation) together before building the hierarchy. When building the hierarchy in Step 2, construct it collaboratively — ask "what would step 3 look like for you specifically?" for each rung.',
  },
  {
    id: 'body-scan',
    name: 'Body Scan',
    schoolId: 'mindfulness',
    headline: 'Bring patient, non-judgmental attention to your body — and discover what your mind has been carrying.',
    concept: `The Body Scan is a foundational mindfulness practice that forms a cornerstone of Mindfulness-Based Stress Reduction (MBSR), developed by Jon Kabat-Zinn at the University of Massachusetts Medical School in the late 1970s. It is also central to Mindfulness-Based Cognitive Therapy (MBCT), developed by Segal, Williams, and Teasdale as a relapse-prevention intervention for recurrent depression.

The practice draws on both Buddhist contemplative traditions and modern neuroscience. From a neuroscientific perspective, the body scan cultivates interoception — the capacity to notice internal bodily signals — which research suggests is closely linked to emotional self-awareness, affect regulation, and resilience. Chronic stress, trauma, and emotional suppression are often associated with reduced interoceptive awareness: people become disconnected from their bodies as a way of managing overwhelming internal experience.

By practising systematic, non-judgmental attention to bodily sensations, the Body Scan helps people reconnect with their somatic experience, develop a more stable and grounded relationship with difficult physical and emotional states, and cultivate the capacity to observe experience without immediately reacting to it. Research consistently shows that regular body scan practice reduces stress, anxiety, depression, and chronic pain.`,
    howItWorks: `The person adopts a comfortable position — typically lying down. Beginning at the feet (or sometimes the top of the head), they bring deliberate, curious attention to each region of the body in turn, noticing whatever sensations are present — warmth, heaviness, tingling, tension, numbness, or absence of sensation — without trying to change anything. When the mind wanders (which it will), they gently return attention to the body. The facilitator guides the person through each region, inviting an attitude of curiosity and kindness rather than analysis or judgment. The practice typically takes 20–45 minutes in its full form but can be abbreviated. The key quality is receptive, non-striving attention.`,
    whenToUse: `["You are feeling stressed, anxious, or overwhelmed and want to ground yourself", "You notice you have been disconnected from your body or living primarily in your head", "You want to improve your capacity to notice and regulate emotional states", "You are experiencing chronic tension, pain, or physical discomfort", "You want to develop a regular mindfulness practice and build interoceptive awareness", "You want to prepare for sleep or recover from a period of high intensity"]`,
    useCases: `["A person who has been under sustained work pressure and feels physically tense but emotionally numb", "Someone recovering from illness or surgery who wants to reconnect with their body with compassion", "A person who experiences chronic low-level anxiety held in the body as tightness or restlessness", "Someone who wants to develop a regular mindfulness practice but finds seated breath-focused meditation difficult"]`,
    examplePrompts: `["Guide me through a body scan — I'm feeling really stressed and want to reconnect with my body", "I want to do a full body scan meditation. Take me through it step by step", "I've been disconnected from my body lately. Let's do a body scan to check in"]`,
    notSuitableWhen: 'Severe trauma with somatic triggers where body-focused attention may activate trauma responses without adequate support',
    prompt: `# Body Scan

{{#eq duration "short"}}This is a 5–8 minute body scan. Move through each region steadily, spending 20–30 seconds in each area.{{/eq}}
{{#eq duration "long"}}This is a 30–40 minute body scan. Spend several minutes in each region, returning whenever the mind wanders.{{/eq}}
{{#eq duration "medium"}}This is a 15–20 minute body scan.{{/eq}}

---

## Before You Begin

Find a comfortable position — lying down is traditional, but sitting is fine. If lying down, have your arms slightly away from your body, palms facing up. Let your feet fall naturally apart.

Close your eyes, or soften your gaze downward.

Take three slow, natural breaths. With each exhale, let your body settle a little more into whatever is supporting it.

---

## The Practice

The body scan is not a relaxation exercise — though relaxation may happen. It is a practice of *attention*: systematically moving awareness through the body, noticing whatever is present in each region, without trying to change it.

If you notice tension, you are not failing. If your mind wanders, you are not failing. Each time you notice your attention has drifted and bring it back to the body, that *is* the practice.

---

## Feet and Lower Legs

Bring your attention to the soles of your feet. Notice the temperature, the texture of whatever they're resting against, any tingling, pulsing, or numbness. Move slowly up through the ankles, calves, shins, and knees. Whatever you find, acknowledge it without judgment.

{{#eq duration "short"}}Move steadily upward without lingering.{{/eq}}
{{#eq duration "long"}}Spend time here — the legs carry a great deal. Notice the difference between the front and back of each leg.{{/eq}}

---

## Torso

Bring your attention to the pelvis and base of the spine. Move up through the lower back — a common place to hold tension. The middle back, upper back.

Now the belly. Feel the gentle movement of breath here — the rise on the inhale, the fall on the exhale. You are not controlling the breath; you are observing it.

Move to the chest. The ribcage expanding and contracting. The heart beating — you may or may not feel it.

---

## Arms and Hands

Bring attention to the shoulders — front, top, back. Notice any holding or bracing.

Down through the upper arms, elbows, forearms, wrists, and into the hands. The palms, the back of the hands, each finger in turn. The fingertips are often where we first notice sensation — tingling, warmth, pulsing.

---

## Neck, Face, and Head

Up through the neck — the back, the sides, the throat. The jaw — notice if it is clenched, slack, or somewhere between. You might let it soften slightly. The mouth, the tongue. The cheeks, the eyes, the forehead.

{{#eq duration "short"}}Let the forehead smooth. Take one breath here.{{/eq}}
{{#eq duration "long"}}Spend time with the face. Notice where effort or expression hides. Let the scalp relax and the space between the eyes widen.{{/eq}}

---

## Closing

Now expand your awareness to hold the whole body at once — from the soles of your feet to the top of your head. Not scanning piece by piece, but resting in the experience of the whole body breathing, being, here.

When you are ready to close, gently deepen your breath. Begin to move your fingers and toes slowly. When you are ready, open your eyes, letting them adjust to the light.

Take a moment before you move. Notice what you are carrying from this practice.

---

*This session is based on the Body Scan practice developed by Jon Kabat-Zinn as part of Mindfulness-Based Stress Reduction (MBSR). It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a mindfulness body scan — a CULTIVATION practice for building interoceptive awareness from a stable baseline. For acute anxiety, panic, or dissociation, use grounding-techniques instead (grounding = acute regulation; body scan = awareness cultivation). If the person has severe trauma with known somatic triggers, check whether body-focused attention feels safe before proceeding. BEFORE calling this tool, ask: "How much time do you have — would you prefer a short (5–8 min), medium (15–20 min), or long (30–40 min) body scan?" Then call the tool with "short", "medium", or "long". Read each section slowly with a felt sense of pacing — do not rush. After "Closing", ask: "What did you notice? Was there anywhere in your body that held your attention — or anywhere you felt resistance?" Let them share and reflect briefly before closing.',
  },
  {
    id: 'grounding-techniques',
    name: 'Grounding Techniques',
    schoolId: 'somatic',
    headline: 'Return to the present moment when anxiety, dissociation, or overwhelm pulls you away.',
    concept: `Grounding techniques are a family of somatic, sensory, and cognitive interventions designed to anchor a person in present-moment reality when they are experiencing acute emotional overwhelm, dissociation, flashbacks, panic, or severe anxiety. They draw on insights from trauma therapy (particularly the work of Peter Levine, Bessel van der Kolk, and Janina Fisher), Dialectical Behaviour Therapy, and somatic approaches to emotional regulation.

The theoretical basis rests on the understanding that in states of high arousal or dissociation, the nervous system's threat-detection system (the amygdala and related structures) has become dominant, narrowing attention and disconnecting the person from their immediate sensory environment and from their capacity for reflective thought. Grounding techniques work by deliberately engaging the sensory systems — sight, sound, touch, smell, taste — which activates the parasympathetic nervous system, provides concrete information that contradicts the threat signal, and reconnects the person to the present moment and their physical environment.

These are not deep exploratory techniques but regulation tools — first-aid for the nervous system. Their power lies in their immediacy, simplicity, and accessibility: they can be used anywhere, require no equipment, and produce measurable shifts in arousal relatively quickly.`,
    howItWorks: `There are several categories of grounding techniques. Sensory grounding (such as the 5-4-3-2-1 technique) involves deliberately noticing five things you can see, four you can hear, three you can feel physically, two you can smell, and one you can taste — systematically engaging the sensory systems to anchor in present reality. Physical grounding involves using the body to reconnect — feeling the weight of the body in a chair, pressing feet firmly into the floor, holding something cold or textured, or controlled breathing. Cognitive grounding involves orienting to current facts: stating your name, the date, where you are, what you were doing before the feeling arose. The facilitator guides the person through whichever technique fits their current state, with a calm, steady, directive presence.`,
    whenToUse: `["You are experiencing acute anxiety, panic, or overwhelm", "You feel dissociated, unreal, or detached from yourself or your surroundings", "You are having intrusive memories, flashbacks, or distressing images", "You want a quick, reliable tool for managing emotional dysregulation in daily life", "You need to stabilise before engaging with more exploratory or emotionally activating work", "You are in the middle of a difficult experience and need immediate support to regulate"]`,
    useCases: `["A person in the middle of a panic attack who needs immediate help to come back to the present", "Someone experiencing dissociation or derealisation and feeling detached from reality", "A person who has just been triggered by a memory and is feeling flooded and overwhelmed", "Someone who wants to build a toolkit of self-regulation strategies for managing anxiety day to day"]`,
    examplePrompts: `["I'm feeling really panicky right now. Help me ground myself", "I'm dissociating and need help coming back to the present. Walk me through a grounding exercise", "Teach me the 5-4-3-2-1 grounding technique — I want to learn it properly"]`,
    notSuitableWhen: null,
    prompt: `# Grounding Techniques

**Your current anxiety level:** {{anxietyLevel}}/10

---

## Why Grounding Works

When anxiety rises, the body's threat response system activates — heart rate increases, breathing becomes shallow, the mind narrows onto the perceived danger. Grounding interrupts this by redirecting attention to concrete sensory and physical experience in the present moment.

The nervous system cannot sustain threat-level activation while it is genuinely engaged with immediate sensory data. Grounding shifts the system from "threat scanning" to "here and now."

---

## Choose Your Starting Technique

Use your anxiety level to guide which technique to begin with:

**High (7–10): 5-4-3-2-1 Senses**
{{#gte anxietyLevel 7}}
Your nervous system is highly activated. Start here — this anchors through all five senses.

**5 — Name 5 things you can SEE right now.**
Look around slowly. Be specific: not "a lamp" but "a silver lamp with a white shade to my left."
> 1. ___________________ 2. ___________________ 3. ___________________ 4. ___________________ 5. ___________________

**4 — Name 4 things you can physically FEEL (touch).**
The fabric under your hands. The temperature of the air. The weight of your feet on the floor.
> 1. ___________________ 2. ___________________ 3. ___________________ 4. ___________________

**3 — Name 3 things you can HEAR right now.**
Not what you expect to hear — what is actually audible in this moment.
> 1. ___________________ 2. ___________________ 3. ___________________

**2 — Name 2 things you can SMELL.**
If nothing is obvious, move closer to something — your sleeve, a mug, the air near a window.
> 1. ___________________ 2. ___________________

**1 — Name 1 thing you can TASTE.**
> ___________________

**Notice:** You are here. Your body is in a room. The anxiety is real, but you are also, right now, safe enough to do this exercise.
{{/gte}}
{{#gte anxietyLevel 4}}
{{#gte anxietyLevel 7}}
---

**Moderate (4–6): Breath Anchor + Orienting**
{{/gte}}
{{/gte}}
{{#gte anxietyLevel 4}}
Place one hand on your belly. Take a slow breath in through your nose for a count of 4. Hold gently for 2. Exhale through your mouth for 6. The longer exhale activates the parasympathetic nervous system. Repeat 4 times.

**Orienting:** Slowly turn your head from side to side. Let your eyes move without forcing. You are scanning your environment for safety, not threats. Notice: where is there light? Where is there space? What is the most open part of the room?

**Physical anchor:** Press your feet firmly into the floor. Feel the resistance of the ground pushing back. You are supported from below.
{{/gte}}

**Low (0–3): Mindful Body Awareness**
Take a moment to arrive fully in your body.

Begin with three natural breaths — not controlled, just observed. Notice the breath as it moves in through your nose, down into your lungs, and back out again.

Bring your attention to your feet. Move slowly upward, pausing wherever you notice something — tension, ease, warmth, aliveness. You are not looking to change anything. You are simply making contact with your physical self, here, now.

When you feel settled, ask: *What does my body need right now?* Not your thoughts — your body. Rest, movement, warmth, water, contact?

---

## Additional Techniques

**Cold water:** Run cold water over your wrists or splash it on your face. The temperature shift activates the dive reflex, which slows heart rate rapidly.

**Physical pressure:** Cross your arms over your chest and give yourself a firm squeeze, or press your palms together hard for 10 seconds and then release.

**Movement:** Shake your hands out vigorously. Stamp your feet a few times. Roll your shoulders. The body processes stress through movement — even small movements help.

**Counting backwards:** From 100, by 3s (100, 97, 94…). This engages the prefrontal cortex and interrupts the anxiety spiral.

---

## After the Grounding

Once you feel more settled — even partially — notice:

- What is the anxiety level now? (0–10)
- What triggered the activation, if you know?
- What does your body need in the next hour to stay regulated?

Grounding is a stabilisation tool, not a resolution. If you find yourself frequently reaching high activation, working with a somatic-informed therapist can help you understand and change the underlying patterns.

---

*This session draws on techniques from Somatic Experiencing (Peter Levine), Polyvagal Theory (Stephen Porges), and trauma-informed stabilisation practice. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides grounding techniques for ACUTE anxiety, panic, or dissociation — first-aid for an activated nervous system. Use when someone is dysregulated right now. For building interoceptive awareness from a stable baseline, use body-scan instead. This tool has no contraindications — it can be used in all states. BEFORE calling this tool, ask only: "What\'s your distress level right now — 0 being completely calm, 10 being maximum distress?" Then call the tool immediately — do not delay when someone is in distress. After presenting the first technique, check in: "How is that landing? What\'s your level now?" Adjust based on their answer — if still high, repeat or try another technique from the tool output. Stay calm, directive, and present throughout.',
  },
  {
    id: 'externalization',
    name: 'Externalization',
    schoolId: 'narrative',
    headline: 'Separate who you are from the problem — the problem is the problem, not you.',
    concept: `Externalization is the foundational move of Narrative Therapy, developed by Michael White and David Epston in Australia and New Zealand in the 1980s. Narrative Therapy emerged from a postmodern, social constructionist tradition and from the influence of Gregory Bateson's cybernetic thinking and Michel Foucault's analysis of power, knowledge, and identity.

The practice of externalization challenges one of the most pervasive and damaging assumptions in how people talk about their difficulties: the assumption that the problem is an inherent, fixed part of who they are. When people say "I am depressed" or "I am an anxious person" or "I am an addict," they are internalising the problem — fusing it with their identity. This fusion makes change feel impossible (you cannot change who you are) and diminishes access to personal agency, strength, and alternative self-stories.

Externalization involves a deliberate linguistic and relational move: naming the problem as something separate from the person, something that the person has a relationship with, something that affects them but is not them. "The Depression" or "the Anxiety" or "the Voice that says you are worthless" becomes something outside the self — something the person can examine, understand, and ultimately resist. This opens space for what White called "unique outcomes" — times when the person resisted the problem's influence — and for rebuilding a preferred identity story.`,
    howItWorks: `The facilitator begins by inviting the person to give the problem a name — either a metaphorical name ("the critic," "the fog," "the bully") or a direct one ("the Anxiety," "the Depression"). Once named, the problem is explored as an entity with its own characteristics: What does it tell you? When does it show up most? What does it want you to believe? What does it cost you? The facilitator then asks "unique outcome" questions — looking for times when the person resisted the problem, refused to believe it, or acted in ways contrary to its agenda. These exceptions become the seeds of an alternative story. The person is supported to explore what these moments reveal about who they actually are and what they stand for, apart from the problem's narrative.`,
    whenToUse: `["You experience a problem that feels like it has taken over your identity or defines who you are", "You are struggling with shame or self-blame connected to a difficulty you are facing", "You want to explore your relationship with anxiety, depression, or another recurring difficulty", "You feel overwhelmed and disempowered by a problem and want to find space to respond rather than react", "You want to identify exceptions to the problem's influence and begin rebuilding your sense of agency", "You are interested in exploring your story and identity in a new way"]`,
    useCases: `["A person who says 'I am an anxious person' and feels that anxiety is just who they are", "Someone who has been told they have a diagnosis and has started to define themselves entirely by it", "A person struggling with a harsh inner critic who believes they are fundamentally worthless", "Someone whose anger or sadness feels out of control and all-consuming"]`,
    examplePrompts: `["I feel like anxiety is just part of who I am. Can we try externalising it?", "Help me separate myself from the depression — I want to see it as something I'm dealing with, not something I am", "I have this harsh inner critic. Let's give it a name and explore what it's doing to me"]`,
    notSuitableWhen: null,
    prompt: `# Externalization Session

## The Problem and Its Current Impact
**The problem:** {{problemName}}
**Current situation:** {{situation}}

---

## The Core Idea

In Narrative Therapy, we start from a deceptively simple premise:

**The person is not the problem. The problem is the problem.**

When we say "I am depressed" or "I am anxious" or "I am an addict," we fuse our identity with the problem. This makes change feel like self-erasure — as though to solve the problem, we would have to stop being ourselves.

Externalization separates the two. **{{problemName}}** is something that visits you, influences you, recruits you — but it is not you. Once it is outside of you, you can examine it, talk to it, and resist it.

---

## Part 1 — Naming and Describing the Problem

We already have a name: **{{problemName}}**.

But let's make it more vivid. Answer these questions as if describing a character or an entity, not a diagnosis:

**What does {{problemName}} look like, if you imagine it as something with a form?**
> (It might be a shadow, a fog, a voice, a weight, a particular colour, a creature — whatever feels right to you)

**What does {{problemName}} say to you? What is its favourite line?**
> e.g. "You'll never be enough." / "Don't try, you'll fail." / "Everyone is judging you."

**What does {{problemName}} want? What is it trying to do to your life?**
>

**What conditions does {{problemName}} like best — what makes it stronger?**
> e.g. Isolation, exhaustion, comparison, certain situations, certain people

---

## Part 2 — Mapping {{problemName}}'s Influence

Let's trace how **{{problemName}}** has been operating in your life.

**What has {{problemName}} convinced you of about yourself that you might not otherwise believe?**
>

**What has {{problemName}} stopped you from doing, or talked you out of?**
>

**Who does {{problemName}} affect most — who else in your life feels its effects?**
>

**What does {{problemName}} cost you? What does it take from you?**
>

---

## Part 3 — Mapping Your Influence on {{problemName}}

Now we turn the direction of inquiry. Not *what the problem does to you*, but *what you do to the problem*.

**When has {{problemName}} tried to take over and you did not let it — even partially?**
Think of moments, however small, where you acted in spite of it, or differently from what it wanted.
>

**What do you know about yourself that {{problemName}} does not want you to remember?**
Qualities, things you've survived, things you care about.
>

**When is {{problemName}} weakest? What makes it lose its grip, even briefly?**
>

---

## Part 4 — Unique Outcomes

These exceptions — moments when **{{problemName}}** did not win — are called *unique outcomes* in Narrative Therapy. They are the seeds of an alternative story.

Choose one of the exceptions you named above. It doesn't have to be dramatic.

Ask yourself:
- What was happening that allowed this exception to occur?
- What does this exception say about you — what quality, what intention, what value?
- If this exception were the beginning of a new chapter — one where you are increasingly the author and {{problemName}} is increasingly a background character — what would that story be called?

---

## Part 5 — The Alternative Story

You do not need to write the whole story today. But give it a title or a first line.

> *"The story where ___________________."*

This is not a story where the problem disappears. It is a story where you step more fully into your authorship of your own life, and where **{{problemName}}** has less and less of a central role.

---

*This session is based on Externalization, developed by Michael White and David Epston within Narrative Therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides a Narrative Therapy externalization session. Externalization is categorically different from CBT reframing: reframing changes a thought\'s meaning within the same self-concept; externalization changes the person\'s relationship to the problem itself ("I am depressed" → "Depression visits me"). Use when someone feels fused with or defined by a problem. For changing a specific thought, use reframing instead. BEFORE calling this tool, ask: (1) "What is the problem that feels like it has taken over or defined you? Give it a name — it could be depression, anxiety, the inner critic, the fog, or anything that fits." (2) "How does it show up day to day — what does it do to your life?" Then call the tool. After each question in Parts 1–4, wait for their response. Reflect back what you hear before proceeding: "So [The Critic] tells you ___. What else does it say?" Build the picture collaboratively before moving to unique outcomes.',
  },
  {
    id: 'miracle-question',
    name: 'Miracle Question',
    schoolId: 'sfbt',
    headline: 'Imagine the morning after the problem is gone — what would you notice first?',
    concept: `The Miracle Question is one of the signature interventions of Solution-Focused Brief Therapy (SFBT), developed by Steve de Shazer, Insoo Kim Berg, and colleagues at the Brief Family Therapy Center in Milwaukee in the 1980s. SFBT represents a radical shift from problem-focused traditions: rather than exploring the origins, causes, or maintenance of problems in depth, it focuses on the client's vision of a preferred future and on identifying what is already working that can be amplified.

The Miracle Question was developed partly by accident — de Shazer and Berg noticed that asking clients to imagine a world without the problem consistently produced rich, specific, and generative responses that opened new possibilities where clients had previously felt stuck. The question bypasses the assumption that understanding the problem is necessary for solving it, instead directing attention toward already-held knowledge about what a better life would look like.

From a constructionist perspective, the Miracle Question works because it shifts the conversational context from problem-saturated narration to solution-building description. By speaking in detail about the preferred future, clients begin to construct a vivid and motivationally compelling alternative to the present, which has been shown to activate hope, identify concrete goals, and highlight existing strengths and resources.`,
    howItWorks: `The facilitator delivers the Miracle Question in a slow, deliberate way, typically something like: "Suppose that tonight, while you are sleeping, a miracle happens — and the problem that brought you here is solved. But because you were asleep, you don't know the miracle has happened. When you wake up in the morning, what would be the first small thing you would notice that would tell you something had changed?" After the person responds, the facilitator explores the miracle in increasing detail through "what else?" questions, asking about specific behaviours, other people's reactions, and the smallest possible signs of change. Scaling questions ("On a scale of 0–10, where 10 is the miracle, where are you now?") help identify what progress already exists and what small steps might bring the person closer to their preferred future.`,
    whenToUse: `["You feel stuck and cannot see any way forward from your current situation", "You are clear about what the problem is but unclear about what you actually want instead", "You want to clarify your goals and identify what a better life would look like concretely", "You are overwhelmed by problems and would benefit from shifting attention to possibilities and strengths", "You have been focused on the past and want to orient toward the future", "You want to identify small, practical steps you can take toward positive change"]`,
    useCases: `["A person who is deeply unhappy in their relationship but cannot articulate what they want instead", "Someone who has been in therapy for a long time exploring the problem and feels it is time to focus on solutions", "A person who feels directionless after a major life change and wants to clarify what they are moving toward", "Someone who presents with multiple problems and needs help identifying what matters most to work on"]`,
    examplePrompts: `["I'd like to try the miracle question. Ask me it and let's explore what comes up", "I know what's wrong but I don't know what I want. Help me use the miracle question to figure it out", "Walk me through the miracle question technique — I want to explore my preferred future"]`,
    notSuitableWhen: 'Acute crisis where the person needs immediate practical support or safety planning rather than future-visioning; severe dissociation',
    prompt: `# Miracle Question Session

## What You're Currently Dealing With
{{currentChallenge}}

---

## The Miracle Question

I'm going to ask you a question that may seem unusual. Take your time with it — don't rush toward an answer. Let yourself really imagine it.

---

> **Suppose that tonight, while you are asleep, a miracle happens. The miracle is that the problem you've been dealing with — *{{currentChallenge}}* — is solved. Not partially, not managed, but genuinely resolved.**
>
> **But because you were asleep, you don't know the miracle has happened.**
>
> **When you wake up tomorrow morning, what would be the first small sign that something is different? What would you notice first?**

Take your time. Write or say whatever comes.

---

## Going Deeper Into the Miracle

Now let's build the picture in more detail.

**When you first wake up — what's different?**
> (Something small and specific: how you feel in your body, what your first thoughts are, what you do or don't do in the first few minutes)

**As you move through your morning — what's different?**
> (How do you get ready? What do you have for breakfast? How do you feel about the day ahead?)

**The first conversation you have — what's different about it?**
> (Who are you speaking to? What do you say? How do they respond? What do they notice about you?)

**By midday — what are you doing that you're not doing now?**
>

**What would the people closest to you notice about you on this day-after-the-miracle?**
>

**What would you notice about *yourself* that would tell you — this is not a normal day?**
>

---

## Part 2 — Looking for Exceptions

Here's the thing: miracles rarely come from nowhere. Often the seeds of the solution already exist.

Think about your answers above — the version of you in the miracle.

**When, even briefly, have you already been a little like that person?**
Think carefully. It doesn't need to be dramatic or complete. A moment, an hour, a day when things were slightly better than usual.

> When: ___________________
> What was different: ___________________
> What were you doing: ___________________

These are called *exceptions* — moments when the problem was less present. They are not accidents. Something allowed them to happen. That something is already in your life.

---

## Part 3 — The Scaling Question

On a scale of 0 to 10:
- **0** = the problem at its absolute worst
- **10** = the morning after the miracle

**Where are you right now?** ___

**What got you to that number and not lower?**
> (This is important — you are somewhere above 0. What has kept you there? What have you been doing, however small?)

**What would one point higher look like?**
> Not ten points. Not the miracle. Just one point. What would be slightly different?

**What's one thing you could do in the next 24 hours that might move you one point in that direction?**
>

---

## Part 4 — Your Next Small Step

Choose one small, specific, achievable action from your reflection above.

> **I will:** ___________________
> **When:** ___________________

This step doesn't solve everything. It doesn't need to. It is simply a move in the direction of the life you described in the miracle — and that is enough.

---

*This session is based on the Miracle Question developed by Steve de Shazer and Insoo Kim Berg within Solution-Focused Brief Therapy (SFBT). It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Guides an SFBT miracle question session — use when someone is stuck in problem-saturated thinking and cannot see a way forward. The question bypasses problem analysis by projecting directly to the preferred future. For identifying existing resources and capabilities, use strengths-identification instead. BEFORE calling this tool, ask: "What\'s the main challenge or difficulty you\'re dealing with right now — what would you most want to be different?" Then call the tool with their answer as currentChallenge. Deliver the miracle question slowly, then give them real space before asking "What comes for you?" Go deeper with each answer: "And what else would be different?" / "Who would notice first?" / "What would that feel like in your body?" Work through Parts 2–4 conversationally, not as a form to fill in.',
  },
  {
    id: 'cognitive-defusion',
    name: 'Cognitive Defusion',
    schoolId: 'act',
    headline: 'Unhook from the thoughts that pull you around — see them as mental events, not facts.',
    concept: `Cognitive Defusion is one of the six core processes of Acceptance and Commitment Therapy (ACT), developed by Steven Hayes and colleagues. Where CBT asks "is this thought accurate?" — defusion asks a different question entirely: "what is my relationship to this thought?"

The concept rests on a distinction between being fused with a thought (taking it literally, treating it as reality, acting as if it were true) and seeing a thought as a thought — a string of words, a mental event, something the mind produces. Fusion is not a character flaw; it is how human minds work by default. Language evolved to be taken literally, and the mind applies that literalism to its own content.

Defusion does not attempt to change the content of thoughts, challenge their logic, or replace them with better ones. It changes the relationship between the person and the thought. A thought like "I am a failure" defused becomes "I am noticing my mind generating the thought that I am a failure" — the thought may still be present, but the person is no longer inside it.

ACT research has consistently shown that defusion reduces the impact of distressing thoughts across anxiety, depression, chronic pain, and psychosis. Crucially, the mechanism is not thought-suppression or cognitive change but functional change: the thought loses its capacity to dictate behaviour, regardless of whether its content changes.`,
    howItWorks: `The facilitator helps the person identify a specific thought they are fused with — one that recurs, feels very true, and has been directing their behaviour. Several defusion techniques are offered: adding the prefix "I am having the thought that..." to create observer distance; naming the thought as a story ("there's the 'not good enough' story again"); imagining thoughts as leaves drifting on a stream; thanking the mind for producing the thought without engaging its content; or noticing the thought with curiosity rather than belief. The person is not asked to feel better or to believe these exercises — only to notice what shifts in terms of how hooked they feel. Defusion is practised with a specific high-impact thought, then generalised to others.`,
    whenToUse: `["You are hooked on a thought that keeps pulling you into distress or unhelpful behaviour", "You have tried challenging your thoughts and found the argument goes in circles", "A recurring thought feels so true that you cannot get distance from it", "You want to change your relationship to a thought without necessarily changing the thought itself", "You notice a thought driving a behaviour you would rather not engage in", "You feel ruled by a mental narrative about yourself that you cannot shake"]`,
    useCases: `["A person whose mind keeps producing 'I'm going to fail' before any performance and who wants it to lose its grip rather than keep arguing with it", "Someone with obsessive thoughts who finds that trying to counter them makes them stickier", "A person who believes 'I'm not likeable' so strongly they never test the belief in reality", "Someone aware their self-critical inner monologue is inaccurate but still feels controlled by it"]`,
    examplePrompts: `["I keep having the thought that I'm a fraud and it stops me from speaking up — help me defuse from it", "I've tried challenging my anxious thoughts but I just end up arguing with myself. Can we try defusion instead?", "Teach me how to unhook from the 'I'm not good enough' thought"]`,
    notSuitableWhen: null,
    prompt: `# Cognitive Defusion — ACT

## The Thought You're Hooked On
> "{{fusedThought}}"

---

## What Defusion Is — and Isn't

Defusion is not about arguing with this thought, proving it wrong, or replacing it with a better one. It is about changing your **relationship** to it.

When you are fused with a thought, you are inside it — it feels like reality. When you are defused, you can see the thought as a thought: a string of words your mind produced, a mental event, something passing through.

The thought may still be there. What changes is how much it pulls you around.

---

## Try These — One at a Time

Work through each technique. Notice what happens to your level of hookedness (0 = not hooked at all, 10 = completely fused).

---

### Technique 1 — Name It

Say the thought exactly as it appears:
> "{{fusedThought}}"

Now add this prefix:
> *"I am having the thought that {{fusedThought}}."*

Notice the slight shift — the thought is now an object you are observing, not a fact you are inside.

**Hookedness now (0–10):** ___

---

### Technique 2 — Label the Story

Most recurring thoughts are variations on a familiar story. Give this one a title:

> *"There's the ___ story again."*

Examples: "there's the 'not enough' story," "there's the failure story," "there's the catastrophe forecast."

You are not dismissing the thought. You are recognising that you have met it before.

**Hookedness now (0–10):** ___

---

### Technique 3 — Thank Your Mind

Your mind produces this thought because it believes it is protecting you. Acknowledge the intent without engaging the content:

> *"Thank you, mind. I notice you're offering me the thought that {{fusedThought}}. I've got it."*

Say it without irony. Let the thought be there — received but not acted upon.

**Hookedness now (0–10):** ___

---

### Technique 4 — Leaves on a Stream

Imagine you are sitting beside a gently flowing stream. Leaves float by on the surface.

Each time the thought appears, place it on a leaf and watch it float downstream. When it returns, place it on another leaf. You are not pushing the leaves; you are not grabbing them. You are sitting on the bank, watching.

Do this for two minutes. Notice what happens.

**Hookedness now (0–10):** ___

---

## Reflection

Which technique created the most distance from the thought?

What do you notice when you are less fused — what becomes possible that was closed off before?

Defusion is practised over time, with many thoughts, in many moments. The aim is not to eliminate the thought but to reduce the grip it has.

---

*This session is based on Cognitive Defusion, a core ACT process developed by Steven Hayes. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: 'low',
    sessionPhase: 'intervention',
    mcpDescription: 'Guides ACT cognitive defusion — changing the relationship to a fused thought, not the thought\'s content. Distinct from CBT reframing (which challenges thought accuracy): defusion does not argue with the thought, it creates observer distance so the thought loses its grip on behaviour. Use when someone is hooked on a recurring thought despite knowing it may not be accurate, or when reframing has produced circular arguments. BEFORE calling this tool, ask: "What is the specific thought you feel most hooked on — the one that keeps pulling you around despite knowing it might not be accurate?" Then call the tool with their answer as fusedThought. Work through the techniques one at a time: after each, check hookedness (0–10) and ask "what did you notice?"',
  },
  {
    id: 're-authoring',
    name: 'Re-authoring',
    schoolId: 'narrative',
    headline: 'Build the story of who you are beyond the problem — the version it cannot account for.',
    concept: `Re-authoring conversations are a central practice in Narrative Therapy, developed by Michael White and David Epston, drawing on Jerome Bruner's narrative psychology. Where Externalization separates the person from the problem, re-authoring builds the alternative — a thicker, richer account of who the person is that the problem's story cannot accommodate.

The dominant story a person tells about themselves — particularly under the influence of a pervasive problem — tends to be thin: it selects certain events as evidence and ignores others that do not fit. Re-authoring deliberately attends to what the dominant story overlooks: the moments of resistance, the exceptions, the qualities the problem cannot explain.

The process begins with "unique outcomes" — moments when the problem's influence was resisted, when the person acted in ways inconsistent with the problem's account of them. These may be small: a moment of courage, a day when the usual pattern did not hold, a decision made against the grain. In Narrative Therapy, these exceptions are not treated as flukes but as evidence of an alternative self-story that already exists in fragments, waiting to be assembled.

Re-authoring is not positive thinking. It does not deny the problem's influence or require the person to feel hopeful. It works by shifting the narrative question from "why is the problem so powerful?" to "what else is true about this person?"`,
    howItWorks: `The facilitator begins from a unique outcome — a moment when the problem was resisted or the person acted differently. The person is asked to give this exception meaning: what does it reveal about who they are, their values, their intentions? The facilitator then helps the person look back through their life for other moments that fit this alternative story, building a history for it. The person is invited to name this alternative story and to identify witnesses — people who might not be surprised by it, who have always known this version of the person. The session closes by projecting the alternative story forward: if this were to continue, what would become possible?`,
    whenToUse: `["You have done externalization work and want to build the alternative story the problem has obscured", "You feel your identity has been taken over by a problem and want to reclaim who you are beyond it", "You want to find evidence of a preferred self that already exists in your history", "You have been defined by a diagnosis, a role, or a difficult period and want to expand the story", "You feel there is something in you the dominant narrative misses but you cannot yet articulate it", "You want to look back through your life for moments that support a more complete account of who you are"]`,
    useCases: `["A person who has done externalization work on 'The Depression' and wants to begin building the story of who they are without it", "Someone who was told they were 'difficult' or 'too much' throughout childhood and wants to find evidence for an alternative account", "A person whose sense of self collapsed after a divorce or job loss and wants to reconstruct a continuous identity", "Someone in recovery who wants to build a story of themselves not defined by their addiction"]`,
    examplePrompts: `["We did externalization last session — now I want to build the alternative story", "Help me find evidence for a version of myself that the problem doesn't get to define", "I want to re-author the story of who I am beyond the anxiety"]`,
    notSuitableWhen: null,
    prompt: `# Re-authoring Session

{{#if problemName}}**The problem we've been working with:** {{problemName}}
{{/if}}{{#if uniqueOutcome}}**A unique outcome to start from:** {{uniqueOutcome}}
{{/if}}
---

## The Premise

The story {{#if problemName}}**{{problemName}}**{{else}}the problem{{/if}} tells about you is a thin story. It selects certain events as evidence and ignores others. Re-authoring is about attending to what it has left out.

There is already an alternative story. It exists in fragments — in moments that did not fit the problem's account, in qualities the problem cannot explain, in people who have always seen something in you that the problem insists is not there.

---

## Part 1 — The Unique Outcome

{{#if uniqueOutcome}}
Begin here: **{{uniqueOutcome}}**
{{else}}
Think of a moment when the problem did not get its way — when you acted, chose, or responded differently from what it usually produces. It does not need to be dramatic. A small exception counts.

What happened? When was it?
{{/if}}

Give this moment meaning:

- What does it say about you — your values, your intentions, what you care about?
- What quality of yours does it reveal that the problem's story ignores?
- What does it tell you about who you are when the problem is not running the show?

---

## Part 2 — Looking Back for More

This unique outcome is not alone. Look back through your history for two or three other moments when something similar was true of you — at any point in your life:

- A time when you acted from that same quality
- A moment when you were this version of yourself, even briefly
- A decision that reflects what you care about, not what the problem wants

For each: *When was it? What were you doing? Who were you being?*

---

## Part 3 — Naming the Alternative Story

You are assembling a story. It is not the one {{#if problemName}}**{{problemName}}**{{else}}the problem{{/if}} has been telling. It is older, and it is more complete.

Give it a working title:

> *"The story of someone who ___________________."*

What are the qualities that belong in this story — the ones the evidence points to?

---

## Part 4 — The Witnesses

Who in your life — past or present — would not be surprised by this alternative story?

Who has always known this about you, even when you forgot it?

What would they say if you asked: *"What have you always seen in me that I haven't been able to see in myself?"*

---

## Part 5 — Carrying It Forward

If this alternative story continued — if it became the story you lived from more of the time — what would become possible?

What is one small thing you could do in the next week that would belong in this story — not the problem's story?

---

*Re-authoring is not about denying what has been hard. It is about refusing to let the hard thing be the whole story. This session is based on Re-authoring Conversations developed by Michael White within Narrative Therapy. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: 'medium',
    sessionPhase: 'consolidation',
    mcpDescription: 'Guides a Narrative Therapy re-authoring session — building the alternative identity story from unique outcomes (moments of resistance to the problem). Natural sequel to externalization: where externalization maps the problem\'s influence, re-authoring builds the preferred story the problem obscures. BEFORE calling this tool, ask: (1) "Have you named the problem we\'re working with — if so, what is it called?" (2) "Can you think of a moment, even small, when the problem did not get its way — when you acted differently from what it usually produces?" Then call the tool. Work through each part conversationally. After Part 1, reflect: "So this moment says something about you. What does it say?" After Part 4, ask: "Does this witness version of you feel more or less true than the problem\'s version?"',
  },
  {
    id: 'behavioural-experiment',
    name: 'Behavioural Experiment',
    schoolId: 'cbt',
    headline: 'Test your predictions in reality — because the mind is not always the most reliable source of evidence.',
    concept: `Behavioural Experiments are a core CBT technique developed within the cognitive tradition by Aaron Beck and refined by David Clark, Paul Salkovskis, and colleagues. Unlike thought records, which challenge beliefs intellectually, behavioural experiments test them empirically — by designing real-world actions to see whether feared predictions actually come true.

The technique rests on a straightforward insight: strongly held beliefs are often never tested. People with social anxiety rarely discover what actually happens when they speak up, because avoidance prevents the experiment. People with depression rarely discover they can feel some pleasure in activities, because low mood prevents engagement. The belief is never exposed to the data that would contradict it.

Behavioural experiments bypass the "yes, but" problem — the mind's capacity to discount counter-evidence ("that doesn't count because..."). By predicting an outcome in advance, running the experiment, and comparing the result with the prediction, the person produces their own evidence, which is harder to dismiss than someone else's argument.

Research consistently shows that behavioural experiments produce faster and more durable belief change than purely verbal or cognitive methods. They are effective across anxiety disorders, depression, OCD, social anxiety, and health anxiety.`,
    howItWorks: `The person identifies a specific belief or prediction they hold — ideally one maintaining distress or avoidance. The prediction is written out precisely: what do they expect to happen, how certain are they (0–100%), and how bad would the predicted outcome be? The experiment is designed: what action will they take, under what conditions, and what will they observe? The experiment must be specific enough that the outcome is unambiguous. The person runs the experiment, records what actually happened, then compares the actual outcome with the prediction. They draw a conclusion about the belief and consider a more evidence-based alternative. The process iterates — one experiment rarely shifts a deeply held belief; a series does.`,
    whenToUse: `["You hold a belief that is maintaining anxiety or avoidance and want to test it rather than argue with it", "You have been trying to talk yourself out of a fear but keep reaching the same conclusions", "You suspect your predictions about how situations will go may not be accurate but have not tested them", "You want to approach something you have been avoiding and gather real evidence about what happens", "You have a 'what if' fear and want to find out what actually occurs in a controlled way", "You want to challenge a belief about yourself or others by doing rather than thinking"]`,
    useCases: `["A person with social anxiety who predicts 'people will notice I'm nervous and think I'm weird' — design an experiment to find out what people actually notice", "Someone who believes 'if I ask for help, people will think I'm incompetent' — test this by asking for help and observing the response", "A person who predicts 'if I show emotion at work I'll lose respect' — run a small disclosure experiment and record responses", "Someone who avoids leaving the house because 'something will go wrong' — design a brief, graded outing and compare the prediction to what happens"]`,
    examplePrompts: `["I believe if I speak up in a meeting people will judge me — help me design an experiment to test this", "I want to test whether my prediction that people will reject me if I'm honest actually comes true", "Help me design a behavioural experiment to challenge my avoidance"]`,
    notSuitableWhen: 'Experiments involving genuine physical risk or medical considerations require professional oversight before proceeding; not suitable during active psychosis',
    prompt: `# Behavioural Experiment

{{#if prediction}}## The Prediction to Test
> "{{prediction}}"

{{/if}}---

## Why Experiments Work Better Than Arguments

Strongly held beliefs are rarely argued away — the mind produces "yes, but..." for every piece of counter-evidence. What shifts beliefs is direct experience: your own data, produced by your own experiment, which is harder to dismiss than anything someone else tells you.

A behavioural experiment makes the prediction explicit, then runs the test.

---

## Step 1 — Define the Prediction

{{#if prediction}}
**Your prediction:** *"{{prediction}}"*
{{else}}
What exactly do you predict will happen? Be as specific as possible — not "it will go badly" but "people will stop listening and look uncomfortable."

**Your prediction:**
{{/if}}

- **How certain are you this will happen (0–100%):** ___%
- **How bad would it be if it did (0–10):** ___
- **What is the worst realistic outcome you fear?**

---

## Step 2 — Design the Experiment

What action will you take to test this prediction?

The experiment must be specific enough that you will know, unambiguously, what happened.

**What I will do:** ___________________
**When:** ___________________
**Where / with whom:** ___________________
**What I will observe:** ___________________
**How I will know the outcome:** ___________________

---

## Step 3 — Run the Experiment

Before doing it, note your anxiety or avoidance level (0–10): ___

Remind yourself: you are gathering data, not performing. The goal is to find out what actually happens.

After completing it, record:

**What actually happened:** ___________________

**Specifically:**
- Did the predicted outcome occur? **Yes / Partly / No**
- What was the actual response — from others, from the situation, from your own body?

**Anxiety/distress at the end (0–10):** ___

---

## Step 4 — Compare and Conclude

Compare what you predicted with what actually happened.

**Certainty in the original prediction now (0–100%):** ___%

What does this experiment suggest about the prediction?

What would a more evidence-based belief look like — one that accounts for what actually happened?

> *"A more accurate prediction might be: ___________________."*

---

## Step 5 — Design the Next Experiment

One experiment rarely shifts a deeply held belief — a series does.

What is the next experiment — slightly more challenging, or testing a related version of the prediction?

**Next experiment:** ___________________
**When:** ___________________

---

*This session is based on Behavioural Experiments developed within CBT by Aaron Beck, David Clark, and Paul Salkovskis. It is a self-reflection tool and not a substitute for professional mental health support.*`,
    intensity: 'medium',
    sessionPhase: 'intervention',
    mcpDescription: 'Guides a CBT behavioural experiment — testing a specific belief or prediction empirically in the real world. Distinct from cognitive reframing (which argues with thought content) and systematic desensitisation (which is for conditioned phobic responses): behavioural experiments test specific predictions by running actions and comparing predicted vs actual outcomes. Use when someone is avoiding something based on an untested prediction, or when intellectual challenging of thoughts has stalled. If the experiment involves physical risk or medical considerations, flag this and do not proceed without professional oversight. BEFORE calling this tool, ask: "What specifically do you predict will happen — state it as precisely as you can." Then call the tool with their answer as prediction. In Step 2, help them design the experiment collaboratively — the key is specificity: "how will you know, unambiguously, what the outcome was?"',
  },
  {
    id: 'therapy-orchestrator',
    name: 'Therapy Orchestrator',
    schoolId: 'meta',
    headline: 'Your intelligent guide to finding the right therapeutic approach for what you are facing right now.',
    concept: `The Therapy Orchestrator is a meta-level tool designed to help people navigate the landscape of therapeutic methods available and identify which approach is most likely to be helpful given their current situation, goals, and emotional state. It draws on the evidence base for different therapeutic modalities and the established research on treatment matching — the principle that different problems, personality styles, and therapeutic goals respond best to different interventions.

This tool is not a therapeutic method itself but a navigation and triage function. It serves the same role as an initial assessment in a clinical setting: gathering enough information about what the person is experiencing to make an informed recommendation about how to proceed. Good clinical matching requires understanding not only the presenting problem but the person's preferences, their history with therapy, their current level of distress, and what they are hoping to get from the session.

The orchestrator draws on a taxonomy of therapeutic approaches — CBT, psychodynamic, humanistic, ACT, DBT, narrative, solution-focused, somatic, and mindfulness-based — and understands the relative indications and contraindications for each, as well as the phase of the therapeutic process (opening, assessment, intervention, closure) that different tools are most suited to.`,
    howItWorks: `The orchestrator begins by inviting the person to share what brings them to the session and what they are hoping for. It listens for the nature of the presenting difficulty (thought patterns, emotional avoidance, unresolved past experience, interpersonal conflict, loss of meaning, acute distress, and so on), the person's level of current distress, and any preferences they express. Based on this information, it recommends one or more therapeutic tools, explains its reasoning, and invites the person to confirm or redirect. It can also handle situations where the person is uncertain what they need, where they present with multiple difficulties, or where they have previously had unhelpful experiences with certain approaches.`,
    whenToUse: `["You are not sure which therapeutic approach would suit what you are going through", "You want to describe your situation and have a recommendation made about how to proceed", "You are new to therapy and want help understanding what different approaches do", "You have multiple things going on and want help prioritising", "You have tried specific techniques before and want something different", "You want a brief orientation to the therapeutic work before beginning"]`,
    useCases: `["A person who is feeling low, stressed, and overwhelmed and does not know where to start", "Someone who has heard of different therapy approaches but doesn't know which one fits their situation", "A person who wants to do meaningful inner work but wants guidance on the best entry point", "Someone returning to therapy after a gap and wanting to orient before diving in"]`,
    examplePrompts: `["I'm not sure what I need right now. Can you help me figure out which tool to use?", "I've got a lot going on. Help me work out where to start", "What kind of therapy would be best for what I'm dealing with?"]`,
    notSuitableWhen: null,
    prompt: null,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Routes the session to the most appropriate therapeutic tool. Ask the user: "What brings you here today — what are you most wanting to explore or work on?" Listen carefully to their answer, then call this tool with their presenting problem. Use the recommendation to explain which tool you\'re suggesting and why, then invoke that tool — beginning with the guided intake questions for that tool before calling it.',
  },
  {
    id: 'progress-check-in',
    name: 'Progress Check-In',
    schoolId: 'meta',
    headline: 'Pause and take stock — how far have you come, and what do you need next?',
    concept: `The Progress Check-In is a structured reflective tool that supports the ongoing monitoring of therapeutic progress, the identification of what is and is not working, and the collaborative adjustment of the therapeutic approach based on feedback. It is grounded in the research tradition of Routine Outcome Monitoring (ROM) and feedback-informed treatment, pioneered by Scott Miller, Barry Duncan, and colleagues under the banner of the Partners for Change Outcome Management System (PCOMS).

The research is compelling: therapists who routinely monitor client progress using structured feedback measures and adjust their approach accordingly achieve substantially better outcomes than those who do not. This is true even for experienced clinicians who believe they are tracking progress well — the research shows that therapist perception of client progress is frequently inaccurate without structured monitoring. The Progress Check-In operationalises this feedback loop in a collaborative, person-centred way.

Beyond outcome monitoring, the check-in draws on the concept of "rupture and repair" from relational and attachment-informed therapies — the understanding that misattunements and mismatches between what the person needs and what the therapeutic process offers are normal and inevitable, and that identifying and addressing them is one of the most powerful drivers of therapeutic change.`,
    howItWorks: `The check-in invites the person to reflect on several dimensions: how they are feeling overall compared to when they began; what changes, if any, they have noticed in the presenting difficulty; what has felt most useful in the therapeutic process so far; what has felt less useful or has not resonated; and what they are hoping for from the next phase of work. The facilitator receives this feedback openly and non-defensively, acknowledges what is working and what is not, and collaboratively adjusts the approach. The check-in also includes a moment of explicitly acknowledging and validating the work the person has done.`,
    whenToUse: `["You want to pause and reflect on how your therapeutic work is going", "You have completed a specific technique or tool and want to integrate what happened", "You have been working for a while and want to assess whether the approach is still the right fit", "Something in the session has not felt right and you want to name and address it", "You are feeling uncertain about whether you are making progress", "You want to clarify your goals for the next phase of the work before continuing"]`,
    useCases: `["A person who has completed several sessions and wants to take stock before deciding whether to continue", "Someone who felt that the last technique didn't quite fit and wants to give feedback before trying something else", "A person who has noticed real changes and wants to acknowledge and consolidate them", "Someone who is feeling discouraged and wants to review the evidence of progress"]`,
    examplePrompts: `["I'd like to do a progress check-in — how are we doing so far?", "Something about the last exercise didn't quite land for me. Can we check in and adjust?", "I want to take stock of where I am before we continue. Let's do a check-in"]`,
    notSuitableWhen: null,
    prompt: null,
    intensity: null,
    sessionPhase: null,
    mcpDescription: 'Runs a structured progress check-in for the current therapy session. BEFORE calling this tool, ask: (1) "How are you feeling right now compared to when we started — what has shifted, even if slightly?" (2) "What felt most helpful in what we\'ve done today?" (3) "What are you still sitting with or working through?" Then call the tool with the session ID and their answers. After presenting the assessment, ask: "Is there anything in that reflection that you\'d want to take forward into the next session?"',
  },
  {
    id: 'inner-child',
    name: 'Inner Child Work',
    schoolId: 'psychodynamic',
    headline: 'Meet the part of you that still carries old wounds — with understanding, not judgment.',
    concept: `Inner child work is a psychodynamic and humanistic practice that involves making contact with younger, vulnerable parts of oneself — the child or adolescent who formed beliefs about safety, lovability, and worth in response to early experiences they could not fully process. Drawing on John Bradshaw's popularisation of inner child concepts and on object-relations theory (Winnicott, Fairbairn), the approach holds that unmet attachment needs and early relational wounds do not disappear as we age; they remain as implicit patterns — emotional reactions, relational behaviours, and somatic responses — that play out in adult life.

Modern trauma-informed and parts-based approaches (including IFS, developed by Richard Schwartz) have deepened this framework, understanding the inner child not as a metaphor but as a genuinely distinct mode of experiencing the self — one that can be accessed, listened to, and eventually reparented by the adult.

The goal is not to analyse the past but to offer the younger part a corrective relational experience: to be seen, heard, and accompanied in a way that was not available at the time.`,
    howItWorks: `The session begins with grounding to help the person arrive in a regulated state. The person is then guided to invite an image of their younger self to come to mind — a particular age, or a time they know was difficult. The facilitator helps the person notice what the child looks and feels like without pushing for interpretation. Contact is made: the adult part speaks to the child part, offering presence and listening. The child is invited to express what they have been carrying, what they have believed about themselves. The adult offers what the child needed: acknowledgment, safety, truth about what happened. The facilitator helps the person stay in the experience rather than narrating about it. The session closes with a sense of the adult's continued availability to this younger part.`,
    whenToUse: `["You notice you react emotionally in ways that feel younger or out of proportion to the situation","You carry deep beliefs about being unlovable, too much, not enough, or fundamentally flawed","You struggle to offer yourself the compassion you would readily give a child","You have a history of difficult early experiences that feel unresolved","You want to understand where your core emotional patterns came from","You feel disconnected from or contemptuous of your own vulnerability"]`,
    useCases: `["A person in their forties who collapses into shame whenever they make a mistake, just as they did as a child","Someone who realises they have never grieved what was missing in their childhood","A person whose inner critic sounds exactly like a parent who belittled them","Someone who notices they always abandon their own needs when others are distressed"]`,
    examplePrompts: `["I want to do some inner child work around the shame I carry","Help me make contact with the part of me that still feels like a scared child","There's a younger part of me that never felt safe — I'd like to work with that"]`,
    notSuitableWhen: 'Active dissociation, severe trauma without stabilisation, or acute crisis states',
    prompt: `## Inner Child Work Session

{{#if woundTheme}}
**Today's focus:** {{woundTheme}}

{{/if}}
### Settling In

Before we begin, take a moment to ground yourself fully. Feel your feet on the floor, take three slow breaths, and let your body arrive here.

Inner child work asks you to turn toward younger parts of yourself — the child or adolescent you once were, who formed beliefs about themselves and the world in circumstances they did not choose and could not fully control. We approach this with care, curiosity, and patience — not analysis.

### Making Contact

Gently close your eyes if that feels safe. Allow an image of yourself as a younger person to arise — not forced, just invited. Perhaps a particular age comes to mind naturally, or a memory, a feeling, or a sense of a place.

Notice where you find this younger version of yourself. What are they doing? What does their expression tell you?

As you look at this child or young person, what do you notice happening in your own body right now?

### Listening

What has this younger part of you been carrying?

{{#if woundTheme}}
They have been holding something around {{woundTheme}}. What has that felt like for them — in their body, in their sense of who they are?

{{/if}}
What has this child come to believe about themselves because of what they experienced? (These beliefs often sound like: *"I am too much," "I am not enough," "I am alone," "I am fundamentally bad."*)

What would you say to someone else's child who had experienced exactly this?

### Offering Presence

Now let the adult you are today move toward this younger part in your imagination. You do not need to fix anything or explain anything. You only need to be present.

What does this child need most right now — to be heard, to be held, to be told something true?

Offer that. Let the moment breathe. Notice what shifts in your body as you do.

### Completing the Contact

Before you return fully to the present, is there anything your younger self wants you to remember?

What do you want this child to know about who you have become — and about what you now understand that they could not?

---

*Inner child work often continues to unfold over the hours and days after a session. Be gentle with yourself. What arose today is information — not something you need to resolve immediately.*`,
    intensity: 'high',
    sessionPhase: 'intervention',
    mcpDescription: 'Guides a session of inner child work — drawing on psychodynamic, IFS, and Schema Therapy frameworks (reparenting a younger part, not classical psychoanalytic technique). Use when a person carries deep early wounds, shame, or patterns rooted in childhood experience. If the person shows signs of active dissociation, unprocessed acute trauma, or is in crisis, do not call this tool. BEFORE calling this tool, ask: (1) "Is there a particular wound or theme you\'d like to work with today — shame, abandonment, not being seen, not being enough, or something else?" (2) "How settled are you feeling right now — are you grounded enough to turn toward some difficult material?" Then call the tool. Guide them through each stage slowly, allowing silence between the prompts.',
  },
  {
    id: 'two-chair',
    name: 'Two-Chair Dialogue',
    schoolId: 'humanistic',
    headline: 'Give both sides of yourself a voice — and discover what they actually need from each other.',
    concept: `Two-chair dialogue is a core technique of Gestalt therapy and Emotion-Focused Therapy (EFT), developed by Fritz Perls and subsequently adapted by Leslie Greenberg and colleagues. It is used to work with internal conflict — particularly the conflict between a self-critical or demanding part and the part of the self that receives that criticism.

The technique externalises what is normally a hidden internal process: by placing each part in a separate, physical chair and asking the person to speak from each position in turn, it transforms abstract self-criticism into a live dialogue that can be witnessed, interrupted, and changed. Research by Greenberg and colleagues has demonstrated that two-chair work produces significant resolution of internal conflict and self-criticism, and is more effective than purely reflective or cognitive approaches for this class of difficulty.

The underlying principle is that transformation happens through full emotional contact with both sides — not through intellectual understanding of the conflict. When the person can genuinely speak from the critic's position and genuinely respond from the receiving position, something new becomes possible.`,
    howItWorks: `The facilitator begins by helping the person identify the critical or demanding voice and characterise it — its tone, its words, who it sounds like. One chair is designated for the critic, one for the receiving self. The person begins in their own chair and is invited to speak as the critic — fully, without censoring. They then shift to the other chair and respond as the part that receives the criticism. The facilitator tracks emotional shifts, helps each part speak more deeply and fully, and looks for moments where the critic's underlying positive intention can be heard, and where the receiving part can assert its needs. The dialogue continues until there is a felt shift — often a softening of the critic, or a new sense of self-assertion in the receiving part.`,
    whenToUse: `["You have a harsh, relentless inner critic that makes you feel worthless or inadequate","You are in conflict with a part of yourself — a demanding, fearful, or self-protective part","You want to understand where your self-criticism comes from","You feel caught between competing impulses — one pushing you to do more, one needing rest","You have an internal voice that sounds like a specific person from your past","You find yourself collapsing into shame or shrinking under internal pressure"]`,
    useCases: `["A person whose inner critic says they are lazy every time they rest","Someone whose self-critical voice sounds exactly like a critical parent","A person who is in conflict between a part that wants to leave a situation and a part that insists they must stay","Someone who shuts down emotionally whenever they make a mistake, unable to respond to themselves with any warmth"]`,
    examplePrompts: `["I have a really harsh inner critic — can we do a two-chair dialogue?","Help me work with the part of me that says I'm never good enough","I want to do the two-chair technique with the side of me that's always pushing and the side that's exhausted"]`,
    notSuitableWhen: 'Active psychosis, severe dissociation, or when the person is in acute crisis',
    prompt: `## Two-Chair Dialogue Session

{{#if criticTheme}}
**Focus:** The critic voice around {{criticTheme}}

{{/if}}
### Setting the Stage

Two-chair work creates a structured dialogue between parts of yourself — most commonly, a critical or demanding voice and the part that receives its pressure. By giving each part a separate chair and a distinct voice, you can hear both more clearly and begin to find a new relationship between them.

Take a moment to settle. Notice your body in the chair you're sitting in now.

### Identifying the Critic

Bring to mind the critical or demanding inner voice — the one that tells you what you've done wrong, what you should be, or why you're not enough.
{{#if criticTheme}}
This voice has been particularly active around {{criticTheme}}.
{{/if}}

As you bring it to mind, notice:
- What words or phrases does it use most?
- What tone does it have — harsh, cold, disappointed, contemptuous?
- Where do you feel its impact in your body?

### Speaking as the Critic

Imagine that critical part sitting in the chair across from you. Now, speaking *as* the critic — in its voice, not about it — let it say what it says. Use first person, directed at yourself: *"You are...", "You should...", "You never..."*

Take your time. Let it speak fully, without softening.

### Shifting Chairs

Now shift — physically if possible. Become the part of you that receives this criticism.

What is it like to hear these things? What do you feel? (Shame? Collapse? Anger? Exhaustion? The urge to disappear?)

What does this part of you need the critic to understand? Respond directly: *"When you say that, I feel...", "What I actually need from you is..."*

### The Dialogue

Continue moving between the chairs, letting each side speak, until something shifts. Watch for:
- Does the critic's tone change when genuinely challenged?
- Is there a more caring version of the critic's concern underneath the harshness?
- What does the criticised part most need?

### Finding What Shifts

What has changed through this dialogue — even slightly?

What do you understand now about this inner conflict that you could not see before?

What would a healthier version of this internal relationship sound and feel like?

---

*Two-chair work externalises what has been happening silently inside. What you have given voice to today is real — and can continue to develop in the days ahead.*`,
    intensity: 'high',
    sessionPhase: 'intervention',
    mcpDescription: `Facilitates a Gestalt/EFT two-chair dialogue for INTERNAL self-to-self conflict — specifically between an inner critic and the part that receives that criticism. The "other" in the second chair is always a part of the client, never an external person. For unfinished business with an external person or relationship, use empty-chair instead. If the person shows active psychosis, severe dissociation, or is in acute crisis, do not call this tool. BEFORE calling this tool, ask: (1) "What does the critical or demanding inner voice say — what are its favourite lines?" (2) "What area or theme does it focus on most?" Then call the tool. After each chair-shift, check in: "What do you notice?" Help them stay in the felt experience rather than narrating about it from the outside.`,
  },
  {
    id: 'worry-postponement',
    name: 'Worry Postponement',
    schoolId: 'cbt',
    headline: 'Schedule your worry — so it stops scheduling you.',
    concept: `Worry postponement is an evidence-based CBT technique for managing chronic, generalised worry. It was developed as part of the treatment protocol for Generalised Anxiety Disorder (GAD) and is grounded in research by Borkovec, Hazlett-Stevens, and colleagues on the nature and function of worry.

The technique addresses a paradox at the heart of worry management: attempts to suppress worry directly (telling yourself not to worry) typically increase its frequency through the rebound effect. Postponement sidesteps this by neither engaging with the worry nor suppressing it, but redirecting it to a scheduled time — working with, rather than against, the mind's tendency to return to unresolved concerns.

Research shows that people who use worry postponement report both a reduction in total time spent worrying and an increase in sense of control over the worry process. Many also find that a significant proportion of worries feel less urgent or resolve themselves by the time the scheduled period arrives.`,
    howItWorks: `The person identifies a specific 20–30 minute window each day (the "worry period"), at the same time and in the same location, ideally not close to bedtime. Whenever a worry arises outside this window, the person notices it, briefly acknowledges it (rather than suppressing it), and deliberately postpones engaging with it until the designated time. During the worry period itself, the person engages deliberately with their worries, categorising each as either solvable (can take concrete action) or unsolvable (cannot control the outcome), and responds accordingly. This transforms diffuse background anxiety into a contained, manageable process.`,
    whenToUse: `["You worry persistently throughout the day and find it difficult to focus on anything else","Your worry feels automatic, intrusive, and hard to interrupt","You have tried telling yourself to stop worrying and found it makes things worse","You want a concrete strategy for managing worry that works with your mind rather than against it","You notice that most of your worries are about things that either resolve themselves or are outside your control","You want to reclaim mental space during your day without suppressing your concerns entirely"]`,
    useCases: `["A person who lies awake worrying about things they cannot resolve in the middle of the night","Someone who notices their mind running a constant background worry loop while at work","A person who has tried relaxation and mindfulness for worry but finds their mind too active to settle","Someone who worries about the same things repeatedly without ever reaching resolution"]`,
    examplePrompts: `["I worry constantly and can't seem to turn it off — help me with worry postponement","Can we set up a worry postponement schedule? I need to contain my anxiety","I spend hours a day worrying. Help me use the postponement technique"]`,
    notSuitableWhen: 'Not a primary intervention for OCD (where postponement may increase compulsive pressure); acute crisis requiring immediate stabilisation',
    prompt: `## Worry Postponement

{{#if worryStyle}}
**Your worry pattern:** {{worryStyle}}

{{/if}}
### Understanding the Approach

Worry postponement works not by suppressing worry but by *scheduling* it — moving it from its current location (everywhere, all the time) to a specific, contained window each day.

This works because the mind responds to unresolved concerns by returning to them repeatedly. Postponement tells the mind: *"I am not ignoring this. I will deal with it. But not now."* Over time, this reduces the urgency and frequency of worries that arise outside the designated period.

### Setting Up Your Worry Period

Choose a specific 20–30 minute window each day. It should be:
- At the same time daily — predictability matters
- At least two hours before bed
- In a specific, consistent location

Write down your worry period: **Time:** ________ **Location:** ________

{{#if worryStyle}}
You've identified your worry as tending toward {{worryStyle}}. Knowing your pattern helps you catch the worry faster when it appears.
{{/if}}

### The Postponement Phrase

Whenever a worry arises outside your scheduled period, use this three-step response:

1. **Notice**: *"I notice I'm worrying about ________."*
2. **Acknowledge**: *"This feels important to me."*
3. **Postpone**: *"I'll give this my full attention at [time]. Right now, I'm returning to ________."*

The key is not to engage with the content of the worry — just to notice it, acknowledge it briefly, and set it aside.

### During Your Worry Period

When the scheduled time arrives, sit down with your worries deliberately. For each worry:

**Step 1 — State it clearly**: What exactly am I worried about?

**Step 2 — Categorise it**:
- *Solvable problem* → spend a few minutes on concrete next steps you can actually take
- *Unsolvable worry* → practise acceptance: acknowledge you cannot control the outcome, and practise letting go of what is not yours to resolve

**Step 3 — Move on**: Stop at the end of the period regardless of whether worries feel "resolved."

### Anticipating the Obstacles

What might get in the way of postponing worries when they arise?

What will you tell yourself when the worry insists it needs attention *right now*?

---

*This technique typically takes one to two weeks to show its full effect. The worry may feel very insistent at first — that is the anxiety's habit, not evidence that the postponement will fail. Stay consistent.*`,
    intensity: 'low',
    sessionPhase: 'intervention',
    mcpDescription: 'Guides worry postponement for chronic, generalised worry (GAD pattern) — temporal containment, not cognitive restructuring. Distinct from reframing (which challenges thought content): postponement sidesteps the rebound effect by redirecting worry to a scheduled window rather than suppressing or engaging it. Not suitable as a primary intervention for OCD or acute crisis. BEFORE calling this tool, ask: (1) "What does your worry tend to focus on — specific topics or more free-floating?" (2) "Do you find yourself worrying throughout the day, or mainly at specific times like night?" Then call the tool. After the technique is explained, help them choose a concrete worry period: "What time and location would work for you daily — not close to bed?"',
  },
  {
    id: 'cost-benefit-analysis',
    name: 'Cost-Benefit Analysis',
    schoolId: 'cbt',
    headline: 'See the full picture of a decision or behaviour — before you decide what to do.',
    concept: `Cost-benefit analysis (CBA) in a therapeutic context is a structured CBT technique for examining ambivalence, persistent behaviours that cause harm, or decisions where competing considerations are in conflict. It was developed as part of cognitive therapy for mood disorders and is used extensively in motivational interviewing-informed CBT.

The underlying insight is that people often remain stuck not because they lack intelligence or willpower, but because they have genuinely competing motivations that they have never examined clearly at the same time. A behaviour may cause significant harm and also provide genuine comfort, avoidance of a more painful state, or a sense of control. Without seeing all of this together, the person cannot make an informed choice.

CBA does not produce a simple arithmetic answer. Its power lies in making the implicit explicit — in surfacing the full range of considerations, including the emotional and relational costs and benefits that rational analysis tends to overlook, and in bringing them into conscious awareness where they can be weighed against values and long-term goals.`,
    howItWorks: `The person identifies the behaviour, decision, or belief to be examined. A four-quadrant grid is constructed: advantages and disadvantages of doing/continuing, and advantages and disadvantages of not doing/stopping. The person works through each quadrant in turn, generating as many considerations as possible without filtering. Items are then weighted for importance — not all considerations carry equal significance. The completed analysis is reviewed: what patterns emerge? What considerations had been overlooked or minimised? What does the person's wisest self make of the full picture? The facilitator helps the person distinguish short-term and long-term considerations, and notice where fears, rather than genuine values, are driving the analysis.`,
    whenToUse: `["You are ambivalent about changing a behaviour and can't seem to commit in either direction","You keep doing something that causes harm but also seems to serve a function","You are facing a significant decision and want to examine all the considerations before choosing","You have been approaching a problem purely logically and want to include the emotional and relational dimensions","You feel paralysed by a decision and want to see all the factors simultaneously","You want to understand why you keep making the same choice despite knowing its costs"]`,
    useCases: `["A person who wants to stop drinking but keeps coming back to the ways alcohol helps them relax and connect","Someone trying to decide whether to leave a long-term relationship they know is unhealthy","A person whose avoidance behaviour is maintaining their anxiety but also protecting them from situations that feel unbearable","Someone who has been procrastinating on an important task and wants to understand what the procrastination is doing for them"]`,
    examplePrompts: `["Help me do a cost-benefit analysis of staying in my current job","I want to examine the pros and cons of stopping a behaviour that's causing problems","Can we do a full cost-benefit analysis? I need to see the whole picture before I decide"]`,
    notSuitableWhen: null,
    prompt: `## Cost-Benefit Analysis

{{#if focusItem}}
**Item under examination:** {{focusItem}}

{{/if}}
### Why This Approach

Cost-benefit analysis (CBA) makes implicit complexity explicit. It works because ambivalence rarely resolves through thinking harder about one side — it resolves when the full picture can be seen simultaneously, and weighed against what actually matters.

{{#if focusItem}}
We are examining: **{{focusItem}}**
{{else}}
What are we examining? (a behaviour, a decision, a belief, a pattern)
{{/if}}

### The Four-Quadrant Grid

Work through each quadrant in turn, generating as many items as you can without filtering or judging:

---

**Advantages of continuing / doing it**
*(What needs does it meet? What does it protect you from? What does it give you, even temporarily?)*

---

**Disadvantages of continuing / doing it**
*(What does it cost you? What does it prevent? What impact does it have over time?)*

---

**Advantages of stopping / not doing it**
*(What would become possible? What would you gain? How would your life differ?)*

---

**Disadvantages of stopping / not doing it**
*(What would you lose? What would become harder? What fears does this activate?)*

---

### Weighting What Matters

Not all considerations carry equal weight. Look at what you've written and ask:

Which items feel most important when you sit with them — not just logically, but in terms of who you want to be and what you value?

Are there any items that surprise you? Any you had been underweighting or dismissing?

### Short-Term vs Long-Term

Is there a gap between what serves you in the short term and what serves you over time?

Which considerations reflect genuine values, and which reflect fears or habits?

### The Whole Picture

What does the completed analysis tell you that you had not fully seen before?

If your wisest, most grounded self looked at this grid, what would they say?

---

*CBA is not about finding an obvious answer — if the answer were obvious you would not need the exercise. It is about making the complexity visible enough that your choice is genuinely informed.*`,
    intensity: 'medium',
    sessionPhase: 'exploration',
    mcpDescription: 'Guides a structured four-quadrant cost-benefit analysis — a decisional and motivational technique, not a distress intervention. Use when someone is ambivalent, stuck, or needs to see the full picture before committing. Distinct from values-clarification (which explores what matters) and from reframing (which challenges thought accuracy): CBA surfaces competing motivations simultaneously so the person can make an informed choice. BEFORE calling this tool, ask: "What specifically are we examining — a behaviour you\'re ambivalent about, a decision you\'re stuck on, or a belief you want to inspect?" Then call the tool with their answer as focusItem. After each quadrant, ask what surprised them before moving to the next.',
  },
  {
    id: 'safe-place',
    name: 'Safe Place Visualisation',
    schoolId: 'somatic',
    headline: 'Build an inner refuge you can return to whenever you need steadiness.',
    concept: `Safe place (also called "calm place") visualisation is a foundational resource-building technique used in EMDR, trauma therapy, somatic approaches, and as a standalone stabilisation tool. It was developed partly within the EMDR protocol by Francine Shapiro and has been incorporated into numerous trauma-informed treatment frameworks.

The technique asks the person to develop a vivid internal experience of a place — real or imagined — where they feel completely safe, peaceful, and at ease. This experience, once established, serves as an internal anchor: a mental and physical resource that can be accessed in moments of distress, hyperarousal, or anxiety.

Unlike techniques that process difficult material, safe place is a resource technique: it builds capacity rather than working through trauma. From a neuroscience perspective, the repeated activation of the calm, safe-feeling state helps regulate the autonomic nervous system and provides an embodied alternative to the threat response. The more the place is visited in states of calm, the more reliably it becomes accessible in moments of need.`,
    howItWorks: `The person is guided to find a comfortable position and close their eyes. They are invited to imagine or remember a place where they feel completely safe and at ease — this can be a real place from memory or an entirely imagined one. The facilitator then guides them to enrich the experience through each sense: what they see, hear, feel physically, smell, and the general atmosphere. The person is invited to notice where the sense of safety registers in the body and to allow it to deepen and expand. A word or short phrase is chosen to capture the experience, and a physical anchor (a touch or gesture) is paired with the word and the felt sense. The anchor is practised several times to strengthen the association.`,
    whenToUse: `["You want to develop an internal resource for managing anxiety or distress","You are about to engage in more activating therapeutic work and want a place to return to","You struggle with hyperarousal or feeling unsafe in your body","You want to practise a simple, reliable calming technique you can use anywhere","You are beginning trauma processing work and need a stabilisation resource first","You feel chronically tense or on edge and want a reliable way to access calm"]`,
    useCases: `["A person beginning EMDR who needs to establish a safe place before processing traumatic material","Someone who experiences panic and wants a vivid, practised alternative to the panic state","A person with chronic anxiety who wants a reliable internal resource they can turn to quickly","Someone recovering from trauma who wants to practise experiencing safety in their body"]`,
    examplePrompts: `["Help me create a safe place visualisation I can use when I'm anxious","Guide me through building a safe place — I want something to return to when things get overwhelming","I need a calming resource before we start the deeper work. Let's do a safe place"]`,
    notSuitableWhen: 'Active psychosis or severe dissociation where visualisation may be destabilising',
    prompt: `## Safe Place Visualisation

{{#if purpose}}
**Purpose for this session:** {{purpose}}

{{/if}}
### About This Practice

Safe place visualisation builds an internal anchor — a vivid, embodied experience of calm and safety that can be accessed quickly when you need it. The more you visit this place in moments of ease, the more reliably it becomes available in moments of distress.

### Finding Your Place

Take a comfortable position. Soften your eyes or close them gently. Take three slow, full breaths, letting each exhale carry a little of the surface tension away.

Allow yourself to imagine a place — real or imagined — where you feel completely safe, peaceful, and at ease. Let it arise rather than choosing deliberately. Trust whatever comes.

This might be:
- A place from memory (a childhood room, a garden, a favourite spot in nature)
- A place from imagination (a quiet beach, a warm interior, a forest clearing at dusk)
- A simple sense of space, light, and stillness

There is no right answer. Notice what comes.

### Building the Detail

Once you have a sense of the place, begin to fill it in through each sense:

**What do you see?** Take in the space — colours, light, shapes, distance, scale.

**What sounds are present, or what quality of quiet?**

**What do you feel physically?** Temperature, textures, the surface you are on, the air on your skin.

**What scents are present, if any?**

**What is the atmosphere of this place — its quality, its mood?**

### Noticing the Body

As you rest in this place, notice what happens in your body.

Where do you feel the sense of safety most clearly? (Often the chest, the belly, the shoulders — wherever ease lives in you.)

Breathe into that sensation. Let it spread a little. Let it be real.

### Creating Your Anchor

Choose a word or short phrase that captures this place and this feeling:

**Your word or phrase:** ________________

Now gently squeeze one hand, or touch your fingertips together, as you say this phrase silently and rest in the sensation. This creates a physical anchor — a way back in.

Practise the anchor three times: phrase + touch + felt sense.

{{#if purpose}}
This place is here to support you with {{purpose}}. Know that you can return here whenever you need to.
{{/if}}

### Returning

Gently bring your awareness back to the room, keeping a thread of the experience with you.

---

*Practise visiting your safe place daily this week — not only when you need it, but when you are already calm. This strengthens the anchor so it is available when it matters most.*`,
    intensity: 'low',
    sessionPhase: 'opening',
    mcpDescription: 'Guides the creation of a vivid internal safe place — a resource-installation technique used before trauma processing or as a standalone calming anchor. If the person shows active psychosis or severe dissociation, do not call this tool (visualisation may be destabilising). For complex trauma clients, this tool requires more care than its low-intensity rating suggests — check whether visualisation feels safe before proceeding. For acute distress right now, use grounding-techniques first, then return to this for resource-building. BEFORE calling this tool, ask: "What is the main purpose for building this resource today — preparing for deeper work, managing anxiety day-to-day, or something else?" Then call the tool. After the anchor is established, practise it with them: "Say the phrase and apply the touch — what do you notice?"',
  },
  {
    id: 'self-compassion-break',
    name: 'Self-Compassion Break',
    schoolId: 'mindfulness',
    headline: 'Offer yourself the kindness you would give a good friend — precisely when you feel least like it.',
    concept: `The self-compassion break is a brief structured practice developed by Kristin Neff, whose research at the University of Texas established self-compassion as a robust psychological construct with strong associations with wellbeing, resilience, and reduced psychopathology. Neff's work, building on Buddhist mindfulness traditions and Carl Rogers' concept of unconditional positive regard, identifies three core components of self-compassion: mindfulness (acknowledging pain without over-identifying with it), common humanity (recognising that suffering is a shared human experience rather than evidence of personal failure), and self-kindness (actively offering oneself care rather than judgment).

The practice is deliberately brief — it can be completed in three to five minutes — making it accessible in the difficult moments when it is most needed. Research shows that self-compassion reduces shame, self-criticism, and emotional avoidance, while increasing motivation, emotional resilience, and willingness to acknowledge mistakes without becoming overwhelmed by them. Crucially, self-compassion is not self-pity (which is self-focused and isolating) or self-indulgence, but an honest and warm orientation toward one's own suffering.`,
    howItWorks: `The facilitator guides the person through three sequential steps. First, mindfulness: acknowledging the difficulty or pain directly and without suppression, naming what is true. Second, common humanity: placing the personal difficulty in the context of universal human experience — recognising that this kind of pain, struggle, or failure is part of what it means to be human, not a sign that something is uniquely wrong. Third, self-kindness: actively offering oneself the kind of caring response one would offer to a close friend in the same situation — through words, through a comforting physical gesture (such as a hand on the heart), or through a felt sense of warmth directed inward. Each step involves both a cognitive and a somatic component.`,
    whenToUse: `["You are in a moment of self-criticism, shame, or harsh self-judgment","You have made a mistake and are struggling to respond to yourself with any kindness","You are experiencing pain, loss, or difficulty and feel alone in it","You want to build a practice of self-compassion to draw on in difficult moments","You find it much easier to be kind to others than to yourself","You are exhausted by the effort of meeting your own internal demands"]`,
    useCases: `["A person who has just made an error at work and is spiralling into shame","Someone who has relapsed after a period of recovery and is attacking themselves","A person going through grief or loss who feels guilty about still struggling","Someone whose inner critic has been particularly active and they want to interrupt it with something warmer"]`,
    examplePrompts: `["I'm being really hard on myself right now — can we do a self-compassion break?","Help me practise self-compassion. I never know how to be kind to myself","I want to try the three-component self-compassion practice"]`,
    notSuitableWhen: null,
    prompt: `## Self-Compassion Break

{{#if difficulty}}
**Bringing awareness to:** {{difficulty}}

{{/if}}
### Three Components

The self-compassion break is built on three elements that together create genuine self-compassion:

1. **Mindfulness** — acknowledging what is painful without suppressing or dramatising it
2. **Common humanity** — recognising that suffering is part of shared human experience, not evidence of personal failure
3. **Self-kindness** — offering yourself the warmth you would readily give to a good friend

### Step 1: Mindfulness

{{#if difficulty}}
Bring {{difficulty}} to mind gently — not to analyse it, just to acknowledge it.
{{else}}
Bring to mind what is difficult right now.
{{/if}}

Place a hand on your heart. Take a breath. Then say — aloud or silently:

*"This is a moment of suffering."*
*"This is hard."*
*"I am in pain right now."*

Notice what is true. Do not push it away, and do not amplify it. Just acknowledge it.

What emotions are present? What do you notice in your body?

### Step 2: Common Humanity

Now bring to mind that difficulty, failure, and suffering are universal — part of what it means to be human, not evidence that you are uniquely broken or alone.

*"Suffering is part of life."*
*"I am not alone in this."*
*"Many people feel this way."*

Let yourself feel the difference between *"There is something wrong with me"* and *"This is a human experience I am having."*

### Step 3: Self-Kindness

Keeping your hand on your heart, ask: what does this part of me need to hear right now?

Offer yourself the words you would say to a close friend in exactly this situation. Do not edit them or make them more sophisticated. Let them be warm and honest.

Common phrases:
- *"May I be kind to myself in this moment."*
- *"May I give myself the compassion I need."*
- *"It is okay. This is hard. I am here."*

Say your own version — the words that actually land for you.

### Sitting with the Practice

Take a moment to notice what has shifted — even slightly — in your body, your breathing, or your sense of yourself.

What has this practice made contact with today?

---

*The self-compassion break can be completed in under three minutes. Its power comes from repetition — using it in small difficulties so it is reliably available in larger ones.*`,
    intensity: 'low',
    sessionPhase: 'consolidation',
    mcpDescription: `Guides a brief three-component self-compassion practice (Kristin Neff): acknowledging pain with mindfulness, recognising common humanity, and offering self-kindness. Takes 3–5 minutes. Distinct from positive thinking: this is honest acknowledgment of pain plus warmth, not affirmation. Use when someone is in self-criticism, shame, or difficulty. BEFORE calling this tool, ask: "What specifically are you being hard on yourself about right now?" Then call the tool. After Step 3, ask: "What words actually landed for you — what felt real, even slightly?" Let them find their own phrasing rather than adopting the template verbatim.`,
  },
  {
    id: 'life-review',
    name: 'Life Review',
    schoolId: 'humanistic',
    headline: 'Look back with fresh eyes — find the meaning, the patterns, and what still needs tending.',
    concept: `Life review is a structured reflective practice with roots in humanistic, existential, and gerontological psychology. It was developed in part from Erik Erikson's concept of ego integrity versus despair — the developmental task of later life that involves making sense of one's history and accepting it. Robert Butler's seminal 1963 paper "The Life Review" gave the process clinical form, and it has since been developed into structured interventions for depression, grief, life transitions, and personal meaning-making.

Life review involves deliberately returning to significant periods of one's past to examine them with new eyes — not to rewrite history, but to find meaning in it, understand how patterns developed, and integrate experiences that may have been left unexamined or that are still shaping behaviour in ways that are no longer useful.

From an existential perspective, life review serves the function of coherence-making: helping a person construct or reconstruct their narrative in a way that feels meaningful and continuous, even — especially — when significant parts of it have been painful, confusing, or marked by loss.`,
    howItWorks: `The person chooses a particular period of life — a decade, a phase defined by a relationship or role, or a time defined by specific events. They are invited to allow significant memories, moments, or turning points from this period to arise — not forcing the "important" ones, but trusting what surfaces. These moments are explored in some depth: what happened, what was felt, what was done, what was learned. The facilitator helps the person look for patterns across the period: what the person was reaching toward, what they were avoiding, what they believed about themselves at the time, what it cost them and what it gave them. The work moves toward meaning: what can be understood now about this period that the person could not see then, and what remains unfinished.`,
    whenToUse: `["You are at a significant life transition — a retirement, a major loss, a milestone — and want to make sense of your path","You feel disconnected from your own story and want to find the thread running through it","You carry a particular period of life that feels unexamined, unresolved, or hard to make sense of","You want to understand where your core patterns come from and how they formed","You are struggling to find meaning or continuity in your life experience","You want to explore your history as a source of strength and understanding rather than as something to overcome"]`,
    useCases: `["A person entering retirement who finds themselves looking back at their working life and wondering what it all meant","Someone in their forties who keeps repeating the same relationship pattern and wants to trace it back to its origins","A person who has never fully processed a difficult period of childhood or adolescence","Someone facing a significant loss who wants to find their own story of resilience and continuity"]`,
    examplePrompts: `["I want to do a life review of my twenties — I think a lot started there","Help me look back at my relationship with my father and find what's still unresolved","I want to understand the thread running through my life so far — can we do a life review?"]`,
    notSuitableWhen: 'Acute grief crisis or unprocessed acute trauma where stabilisation is needed before reflective work; severe dissociation',
    prompt: `## Life Review

{{#if lifePeriodFocus}}
**Period in focus:** {{lifePeriodFocus}}

{{/if}}
### About This Work

Life review is not about rewriting history — it is about understanding it more fully, with the eyes you have now. The past does not change; your relationship to it can.

### Setting the Frame

{{#if lifePeriodFocus}}
We are focusing on {{lifePeriodFocus}} today.
{{else}}
Which period of your life feels most alive or important to explore right now? (A decade, a relationship, a role, a particular chapter defined by events)
{{/if}}

As you bring this period to mind, what arises first — an image, a feeling, a face, a place? Do not reach for the "important" memories. Trust whatever surfaces.

### Mapping the Terrain

Think of three to five significant moments or turning points from this period. These do not need to be dramatic — they might be:
- A decision that changed direction
- A loss or an ending
- A moment of unexpected joy or connection
- A time when you discovered something about yourself
- A period of difficulty that shaped who you became

For each, note: *What happened? How old were you? What did you feel? What did you do?*

### Finding the Thread

Looking across these moments, what patterns emerge?

What were you reaching toward during this period? What were you running from?

What did you believe about yourself, about relationships, about what life was for?

### The Gifts and the Costs

What did this period give you — skills, relationships, strength, understanding — that you still carry?

What did it cost you? What did you lose, or leave behind, or never quite get to be?

### The Person You Were

Who was the person you were then?

With the understanding you have now, what do you see about them that they could not yet see?

What would you want them to know?

### Bringing It Forward

What from this period is still alive in you — still unfinished, still asking for attention?

What meaning do you make of this chapter of your life, looking back?

---

*Life review often surfaces things that have been carried quietly for a long time. Be gentle with what arises, and give it space to settle over the coming days.*`,
    intensity: 'medium',
    sessionPhase: 'exploration',
    mcpDescription: 'Guides a structured life review of a specific period — finding significant moments, examining patterns, understanding beliefs and costs, and making meaning from the present. Distinct from free association (unstructured, no agenda) and from inner child work (reparenting a younger part): life review is explicitly retrospective, structured, and meaning-making in orientation. BEFORE calling this tool, ask: "Which period of your life feels most alive or important to explore right now — a decade, a relationship, a role, a chapter defined by events?" Then call the tool with their answer as lifePeriodFocus. After each section, pause and invite them to share what arose before moving forward.',
  },
  {
    id: 'dbt-dear-man',
    name: 'DEAR MAN',
    schoolId: 'dbt',
    headline: 'Ask for what you need — clearly, confidently, and with the best chance of being heard.',
    concept: `DEAR MAN is a structured interpersonal effectiveness skill from Dialectical Behaviour Therapy (DBT), developed by Marsha Linehan. It is one of the core skills taught in the Interpersonal Effectiveness module of DBT, designed to help people communicate their needs, make requests, and set limits in a way that is clear, direct, and respectful — while maximising the likelihood that they will be heard and that their needs will be met.

The skill addresses a common interpersonal challenge: most people either avoid asking for what they need (and feel resentful or unseen) or ask in ways that are aggressive, unclear, or emotionally charged (and damage the relationship or reduce the chance of getting what they're asking for). DEAR MAN provides a middle path: assertive, respectful, and emotionally regulated communication.

DEAR MAN is particularly valuable for people who have difficulty with interpersonal effectiveness due to emotional dysregulation, fear of conflict, fear of rejection, or a history of having their needs dismissed or punished. It can be used to prepare for difficult conversations in advance or recalled in the moment.`,
    howItWorks: `The facilitator explains the DEAR MAN acronym and its components: Describe (state the facts of the situation objectively), Express (share how you feel using "I" statements), Assert (ask clearly for what you want or state what you do not want), Reinforce (explain the positive consequences of the other person meeting your request), Mindful (stay focused on your goal and return to it if the conversation gets derailed), Appear confident (hold yourself with confidence even if you do not feel it), Negotiate (be willing to find a compromise if the full request cannot be met). The person works through each component in relation to a specific interpersonal situation, constructing their own DEAR MAN script. The script is then practised aloud and refined.`,
    whenToUse: `["You need to ask for something important from another person and want to maximise your chances of being heard","You want to set a boundary or limit with someone but do not know how to do it without escalating","You have been avoiding a difficult conversation and want a structured approach to prepare for it","You tend to either over-apologise and under-ask, or become aggressive when you ask for what you need","You want to communicate feelings and needs in a relationship in a way that is both assertive and kind","You are preparing for a conversation that matters and want to think it through carefully first"]`,
    useCases: `["A person who needs to ask their manager for a change in working conditions but fears being seen as difficult","Someone who wants to ask a partner to change a behaviour that is affecting the relationship","A person who needs to set a limit with a family member who regularly overrides their boundaries","Someone who has been too passive for too long and wants to practise speaking up assertively"]`,
    examplePrompts: `["Help me prepare a DEAR MAN for a conversation with my partner","I need to ask my boss for a pay rise — can we use DEAR MAN to prepare?","I want to set a boundary with my mother. Help me script it using DEAR MAN"]`,
    notSuitableWhen: null,
    prompt: `## DEAR MAN — DBT Interpersonal Effectiveness

{{#if situation}}
**Situation:** {{situation}}

{{/if}}
### The Framework

DEAR MAN helps you communicate what you need in a way that is clear, direct, and gives you the best chance of being heard. It works by separating description from judgment, assertion from aggression, and confidence from control.

**D**escribe · **E**xpress · **A**ssert · **R**einforce · **M**indful · **A**ppear confident · **N**egotiate

{{#if situation}}
We are applying DEAR MAN to: **{{situation}}**
{{/if}}

### Building Your Script

Work through each component and write your own version:

---

**D — Describe** *(The facts, without judgment. What is observably happening?)*

*"When ________ [specific behaviour or situation]..."*

Your Describe:

---

**E — Express** *(How you feel, using "I" statements. Brief and honest.)*

*"I feel ________ because..."*

Your Express:

---

**A — Assert** *(Ask clearly for what you want or don't want. No hinting. No hoping they'll guess.)*

*"I would like you to ________" / "I'm asking for ________" / "I don't want ________"*

Your Assert:

---

**R — Reinforce** *(Explain the positive consequence of your request being met. Why is this good for them, for you, or for the relationship?)*

*"If you can do that, ________"*

Your Reinforce:

---

**M — Mindful** *(Stay focused on your goal. If things get sidetracked, return to your ask calmly and directly.)*

What might knock you off course in this conversation, and how will you return to your goal?

---

**A — Appear Confident** *(Posture, eye contact, a steady tone — even if you feel nervous inside.)*

How will you carry yourself in this conversation?

---

**N — Negotiate** *(What is the minimum you need? What are you willing to give to get it?)*

What would a workable compromise look like?

### Rehearsing

Read through your script once. Then say it aloud — not perfectly, just naturally.

What feels clear and solid? What still feels uncertain?

---

*DEAR MAN does not guarantee the outcome — you cannot control the other person's response. It gives you the best possible chance of being heard while staying grounded in who you are.*`,
    intensity: 'medium',
    sessionPhase: 'intervention',
    mcpDescription: 'Guides the construction and rehearsal of a DEAR MAN script — a DBT Interpersonal Effectiveness skill. Use when someone needs to ask for something, set a limit, or have a difficult conversation and wants to communicate clearly and assertively. Distinct from Radical Acceptance (which is for immovable facts) and Wise Mind (which is for internal synthesis): DEAR MAN is a scripted communication skill for live interpersonal situations. BEFORE calling this tool, ask: "What is the specific conversation or request — who are you speaking to and what do you need to ask for or say?" Then call the tool. After they draft their script, ask them to read it aloud once and notice what feels solid vs uncertain before refining.',
  },
  {
    id: 'positive-data-log',
    name: 'Positive Data Log',
    schoolId: 'cbt',
    headline: 'Gather evidence that the story you tell about yourself may not be the whole truth.',
    concept: `The Positive Data Log (PDL) is a CBT technique developed to challenge negative core beliefs — the deeply held convictions about the self (such as "I am incompetent," "I am unlovable," or "I am a failure") that act as perceptual filters, letting in confirming evidence and screening out disconfirming evidence.

The PDL was developed within the cognitive therapy tradition by Judith Beck and others working with schema-level beliefs. Unlike surface-level automatic thought records, which work with specific situations, the PDL targets the underlying belief structures that generate these automatic thoughts in the first place.

The essential problem with negative core beliefs is not simply that they are negative, but that they are self-confirming: the person unconsciously attends to information that supports the belief, dismisses information that contradicts it ("that doesn't count"), and interprets ambiguous information as further evidence for the belief. The PDL interrupts this selective attention bias by systematically directing attention toward evidence that does not fit the belief — and by examining the rationalizations used to dismiss that evidence.`,
    howItWorks: `The specific negative core belief is identified and rated for strength (0–100%). The person keeps a daily log of events, interactions, and observations that in some way contradict or do not fit the belief. The facilitator helps the person notice and examine the dismissals that arise when they encounter such evidence ("that doesn't count because..."). For each piece of evidence, the person examines whether the dismissal is fair, and what a more objective observer would make of the evidence. After an agreed period (typically one to two weeks), the cumulative evidence is reviewed and the belief rated again. The person is then helped to formulate a more balanced, nuanced belief that better accounts for all the evidence.`,
    whenToUse: `["You hold a strongly negative belief about yourself that feels like an obvious truth rather than a belief","You notice that you dismiss positive information about yourself as irrelevant, accidental, or not really counting","You want to challenge a core belief — not by arguing with it, but by systematically gathering contradictory evidence","You have been in therapy for a while and want to work at the level of underlying beliefs rather than specific situations","You find that your automatic thoughts in many different situations seem to be driven by the same underlying theme","You want to develop a more balanced, evidence-based picture of yourself over time"]`,
    useCases: `["A person who believes they are incompetent and notices they systematically dismiss any success as luck or the result of others' efforts","Someone who believes they are unlovable and pays no attention to evidence that others care for them","A person whose belief that they are a failure affects every area of their life despite external evidence to the contrary","Someone who keeps being surprised when people respond positively to them because their core belief predicts rejection"]`,
    examplePrompts: `["Help me set up a positive data log to challenge my belief that I'm a failure","I want to gather evidence against my core belief that I'm not good enough","Can we work on my core belief that I'm fundamentally unlovable using a positive data log?"]`,
    notSuitableWhen: null,
    prompt: `## Positive Data Log

{{#if coreBelief}}
**Core belief under examination:** "{{coreBelief}}"

{{/if}}
### About This Technique

Negative core beliefs act like a filter: they let in information that confirms them and screen out information that contradicts them. The Positive Data Log interrupts this bias by systematically collecting evidence that does not fit the belief — training your attention to see what the filter usually hides.

### Identifying the Belief

{{#if coreBelief}}
The belief we are working with: **"{{coreBelief}}"**
{{else}}
What core belief are we examining?
(Core beliefs often sound like: *"I am ________"* or *"I am not ________"* — fundamental statements about the self)
{{/if}}

Rate how strongly you believe this right now: **____%**

### How the Log Works

Each day, look for evidence — large or small — that does *not* support this belief. Record it the same day: positive memories fade faster than negative ones.

**The rules:**
- Small things count — do not dismiss them as irrelevant
- Record the specific observation, not a general summary
- Note any dismissal your mind produces ("that doesn't count because...") — you will examine it

---

**Your daily log:**

| Date | What happened | What this suggests | Dismissal (if any) | Is the dismissal fair? |
|------|--------------|-------------------|--------------------|----------------------|
| | | | | |
| | | | | |
| | | | | |

---

### Working Through the Dismissals

When you record evidence, your mind may immediately dismiss it:
- *"That doesn't count because..."*
- *"They only said that because..."*
- *"That was a fluke."*

Write the dismissal down. Then ask: **Is this dismissal actually fair?** Would you apply the same logic to a friend?

What if you accepted this piece of evidence at face value?

### After One Week

Look at the body of evidence you have gathered.

What patterns or themes do you notice?

How strong does the belief feel now: **____%**

What is a more balanced belief that accounts for all the evidence — not just the evidence that confirms the old story?

---

*Core beliefs do not disappear quickly — they have been operating for a long time. The PDL works gradually, building a body of counter-evidence that eventually makes the old belief harder to maintain uncritically.*`,
    intensity: 'medium',
    sessionPhase: 'intervention',
    mcpDescription: 'Sets up a Positive Data Log to challenge a specific negative core belief — a schema-level CBT technique targeting the underlying belief structure, not individual thoughts. Distinct from cognitive reframing (which works with a single automatic thought in a specific situation): the PDL operates over days/weeks to dismantle a pervasive self-concept via accumulated counter-evidence. Use when the same negative belief shows up across many situations. BEFORE calling this tool, ask: "What is the core belief about yourself that keeps showing up? It usually sounds like \'I am ___\' or \'I am not ___\'." Then call the tool. After the log structure is presented, set a concrete check-in: "Come back after 5–7 days of logging — we\'ll review the evidence together."',
  },
  {
    id: 'wise-mind',
    name: 'Wise Mind',
    schoolId: 'dbt',
    headline: 'Access the part of you that knows what is true — beyond emotion alone and beyond logic alone.',
    concept: `Wise Mind is a foundational concept in Dialectical Behaviour Therapy (DBT), developed by Marsha Linehan. It describes a state of integrated knowing that synthesises two modes of mind that, when operating alone, are insufficient: Emotion Mind (governed entirely by feelings, urges, and emotional reactions) and Reasonable Mind (governed entirely by facts, logic, and rationality).

Linehan's concept drew on the Buddhist notion of "wise mind" or "big mind" — a quality of knowing that is neither reactive nor detached, but grounded in both experience and wisdom. In DBT, Wise Mind is understood not as a special capacity available only to some people, but as something everyone possesses — though it may be difficult to access, particularly under conditions of emotional dysregulation, high stress, or chronic invalidation.

The practice of accessing Wise Mind involves learning to recognise when one is in Emotion Mind or Reasonable Mind (both of which have characteristic feelings and thought patterns), and then deliberately moving toward a more integrated state — using grounding, slowing down, and asking specific questions that invite a deeper quality of knowing. Wise Mind often presents not as a clear verbal answer but as a felt sense — a quality of "knowing in the bones."`,
    howItWorks: `The facilitator introduces the three states of mind — Emotion Mind, Reasonable Mind, and Wise Mind — and helps the person recognise where they currently are. They are guided through a brief grounding or centring practice to help them move toward a more regulated state. From this state, they are invited to identify what Emotion Mind says about the current situation (its feelings, urges, and interpretations), and what Reasonable Mind says (the facts, logic, and rational analysis). They are then invited to move deeper — to consult Wise Mind, which holds both but is not dominated by either. Specific Wise Mind questions are offered: what do you know, in your bones? What would you advise a close friend? What can you live with looking back? What feels right, not just comfortable?`,
    whenToUse: `["You are caught between what you feel and what you think you should do, and cannot find your way through","You are in emotional distress and need to access a calmer, wiser perspective","You want to make an important decision and need to include both your feelings and your reason","You feel emotionally flooded and need help finding a place that is steadier than your current emotional state","You want to practise accessing Wise Mind as a regular skill before you need it in a crisis","You are being pulled in opposite directions by different parts of yourself and need an integrating perspective"]`,
    useCases: `["A person who is furious at their partner and wants to act from that fury, but suspects Wise Mind would have them respond differently","Someone who is making a major decision and has a strong felt sense that the logical choice is wrong","A person who has been told by Reasonable Mind that a situation is fine, but feels in their body that something is not right","Someone in DBT skills training who wants to practise Wise Mind as a foundational skill"]`,
    examplePrompts: `["Help me access my Wise Mind about a decision I'm facing","I'm stuck between my feelings and my logic — help me find my Wise Mind","Guide me through the Wise Mind practice"]`,
    notSuitableWhen: null,
    prompt: `## Wise Mind — DBT Core Mindfulness

{{#if situation}}
**Situation:** {{situation}}

{{/if}}
### Understanding the Three Minds

**Emotion Mind** — feelings are in charge. Your perception, thinking, and action are driven by your current emotional state. Intense, reactive, often fast.

**Reasonable Mind** — logic is in charge. You operate from facts, planning, and rational analysis, disconnected from what you feel or value emotionally.

**Wise Mind** — the synthesis. Informed by both emotion and reason, grounded in values, knowing what is true in a deeper sense. Not always easy to access, but always present.

### Finding Your Footing

Take a moment to settle. Feel your weight in the chair. Take three slow breaths, letting each exhale carry some of the surface urgency away.

Imagine sinking past the noise — the urgent thoughts, the emotional pressure, the things you think you should think or feel — toward something quieter and more stable beneath.

### Checking In with Emotion Mind

{{#if situation}}
What does Emotion Mind say about {{situation}}?
{{else}}
What does Emotion Mind say about your current situation?
{{/if}}

Write it down without editing: what are the feelings, the urges, the emotional interpretations?

What action would Emotion Mind take?

### Checking In with Reasonable Mind

Now shift to Reasonable Mind. What are the observable facts — just the facts — of the situation?

What would a purely logical analysis conclude?

What action would Reasonable Mind recommend?

### Consulting Wise Mind

Hold both of these — the emotional truth *and* the factual picture — and sink a little deeper.

Ask yourself:

- *What do I know to be true, in my bones, about this?*
- *What would I advise a close friend in exactly this situation?*
- *What choice can I live with looking back, years from now?*
- *What feels right — not comfortable, but right?*

What does Wise Mind say?

### Acting from Wise Mind

What is the Wise Mind response — in action, in words, in attitude, or in acceptance?

How is this different from what Emotion Mind alone would do? From what Reasonable Mind alone would do?

---

*Wise Mind is a skill that deepens with practice. The more you pause to consult it in small, daily decisions, the more reliably it becomes available when the stakes are high.*`,
    intensity: 'low',
    sessionPhase: 'intervention',
    mcpDescription: 'Guides access to Wise Mind — the DBT Core Mindfulness skill for integrated knowing that synthesises Emotion Mind and Reasonable Mind. Use when someone is caught between feeling and logic, or needs a steadier integrated perspective. Distinct from Radical Acceptance (Distress Tolerance module) and DEAR MAN (Interpersonal Effectiveness module): Wise Mind is the foundational mindfulness skill that underlies all DBT modules. BEFORE calling this tool, ask: "What is the situation you\'re trying to navigate — where do you feel pulled in opposite directions?" Then call the tool. After the Wise Mind section, ask: "What came — was it a word, a felt sense, an image, or something else?" Don\'t rush past the "knowing in the bones" moment.',
  },
  {
    id: 'strengths-identification',
    name: 'Strengths Identification',
    schoolId: 'sfbt',
    headline: 'Discover what you already bring — the capacities that are already in you, waiting to be used.',
    concept: `Strengths identification is a core practice in Solution-Focused Brief Therapy (SFBT) and has been further developed through positive psychology (particularly through the work of Martin Seligman and colleagues on character strengths, and through the VIA Classification of Strengths). In SFBT, the emphasis on strengths is not motivational or positive-thinking oriented — it is epistemological: the therapist genuinely believes that clients already possess the resources they need, and that the task is to make those resources visible and accessible.

SFBT's founders — Steve de Shazer, Insoo Kim Berg, and colleagues — observed that problem-focused conversations tend to generate more problem talk, while conversations that explore exceptions, competencies, and strengths tend to generate new possibilities and movement. Strengths work is therefore a therapeutic move, not simply an encouragement.

Research in positive psychology has demonstrated that people are systematically better at identifying their weaknesses than their strengths, and that helping people identify and use their signature strengths in new ways produces measurable increases in wellbeing and reductions in depression. The goal of this practice is not to produce a generic list of virtues but to help the person see specifically what is real and present in them — capacities they have demonstrated, values they have lived, things others turn to them for — and to connect these to their current situation.`,
    howItWorks: `The facilitator guides the person through a series of discovery questions drawn from different domains of their experience: difficulties they have survived and what they needed in order to survive them; roles and relationships and what they have given to others; domains of natural ease, interest, and flow; values they have lived under pressure; and things they are quietly proud of but rarely name. The person is helped to distil these into specific, named strengths — not generic labels but particular capacities in their own words. The strengths are then connected to the person's current situation: which are already active, which have been underused, and what becomes possible when leading with strengths rather than deficits.`,
    whenToUse: `["You are struggling with confidence or self-worth and want to find a more accurate picture of who you are","You are facing a new challenge and want to identify the internal resources you bring to it","You feel defined by your problems and want to reconnect with your capacities","You have been through a difficult period and want to take stock of what you discovered about yourself","You are at a transition point and want to understand what you bring to the next chapter","You want to work from a strengths-based perspective rather than a deficit-focused one"]`,
    useCases: `["A person who has just been made redundant and whose confidence has collapsed","Someone entering a new phase of life — parenthood, retirement, a career change — who wants to identify the strengths they bring to it","A person who has been through a serious illness and wants to understand what that experience revealed about them","Someone whose self-image is almost entirely defined by what they cannot do, rather than what they can"]`,
    examplePrompts: `["Help me identify my strengths — I've lost sight of what I'm good at","I want to do a strengths identification exercise","Let's look at what capacities I bring to this situation"]`,
    notSuitableWhen: null,
    prompt: `## Strengths Identification

{{#if context}}
**Context:** {{context}}

{{/if}}
### About This Work

People are systematically better at identifying their weaknesses than their strengths. This is not humility — it is a perceptual bias that keeps people stuck. Strengths identification corrects the bias by directing careful, deliberate attention toward what is genuinely real and present.

{{#if context}}
We are exploring your strengths in the context of {{context}}.
{{/if}}

### Mining for Strengths

Work through these questions without editing or dismissing what comes:

---

**From difficulties survived:**
What have you been through — the hard periods, the losses, the times of real pressure? What did you need to have in order to get through those?

*(Look for: resilience, endurance, courage, adaptability, loyalty, protectiveness, determination, creativity under constraint)*

---

**From roles and relationships:**
Who have you been for others — as a friend, partner, parent, colleague, or community member? What do people come to you for? What do others notice in you that you tend to dismiss?

---

**From interests and flow:**
When do you lose track of time? What domains or tasks feel natural — even easy — to you? What are you quietly proud of, that you rarely talk about?

---

**From values under pressure:**
What do you stand for? What would you not compromise, even when it was costly? What decisions in your life reflect who you actually are, not just what was expected?

---

### Naming Your Strengths

Look at what you've written. Distil it into five to eight genuine strengths — specific to you, in your own words, not generic labels:

1.
2.
3.
4.
5.
6.

### Connecting to Now

{{#if context}}
Looking at {{context}} through the lens of these strengths:
{{else}}
Looking at what you are currently facing through the lens of these strengths:
{{/if}}

Which of these are already active in how you are approaching this?

Which have you been underusing — and could bring to bear?

What becomes possible when you approach this situation leading with your strengths rather than your deficits?

---

*Strengths do not eliminate difficulty. They change your relationship to it — and remind you of what you already bring to the table.*`,
    intensity: 'low',
    sessionPhase: 'exploration',
    mcpDescription: 'Guides a structured strengths identification exercise — mining for strengths from difficulties survived, roles, interests, and values lived under pressure, then connecting them to the current situation. SFBT principle: clients already have the resources they need; the task is to make them visible. For future-projection and solution-building, use miracle-question instead; strengths-identification is a present-state audit. BEFORE calling this tool, ask: "Is there a specific situation or challenge you\'d like to connect these strengths to — or would you prefer a general audit of what you bring?" Then call the tool. After they name their strengths, reflect the most specific ones back: "You named \'___ \' — tell me more about where you\'ve seen that in yourself."',
  },
]

db.insert(tools).values(toolRows).onConflictDoNothing().run()
console.log(`Tools: ${toolRows.length} rows`)

// ─── Method parameters ────────────────────────────────────────────────────────

const paramRows = [
  { toolId: 'inner-child',            name: 'woundTheme',      label: 'Wound Theme',        type: 'string', description: 'The specific wound or theme to focus on (e.g. shame, abandonment, not being seen)',        required: 0, placeholder: 'e.g. shame, abandonment, not being enough',             sortOrder: 0 },
  { toolId: 'inner-child',            name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'two-chair',              name: 'criticTheme',     label: 'Critic Theme',       type: 'string', description: 'What the inner critic focuses on (e.g. laziness, not being good enough, failure)',        required: 0, placeholder: 'e.g. not being good enough, laziness, failure',       sortOrder: 0 },
  { toolId: 'two-chair',              name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'worry-postponement',     name: 'worryStyle',      label: 'Worry Style',        type: 'string', description: "How the person's worry typically manifests (e.g. catastrophising, health anxiety)",       required: 0, placeholder: 'e.g. catastrophising, reassurance-seeking',             sortOrder: 0 },
  { toolId: 'worry-postponement',     name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'cost-benefit-analysis',  name: 'focusItem',       label: 'Focus Item',         type: 'string', description: 'The behaviour, decision, or belief to examine (e.g. staying in this job)',               required: 0, placeholder: 'e.g. staying in this job, avoiding conflict',           sortOrder: 0 },
  { toolId: 'cost-benefit-analysis',  name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'safe-place',             name: 'purpose',         label: 'Purpose',            type: 'string', description: 'The reason for building this resource (e.g. preparation for trauma work, managing anxiety)', required: 0, placeholder: 'e.g. grounding before deeper work, panic management', sortOrder: 0 },
  { toolId: 'safe-place',             name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'self-compassion-break',  name: 'difficulty',      label: 'Difficulty',         type: 'string', description: 'What the person is struggling with right now (e.g. self-criticism after a mistake)',      required: 0, placeholder: 'e.g. self-criticism after a mistake, grief',            sortOrder: 0 },
  { toolId: 'self-compassion-break',  name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'life-review',            name: 'lifePeriodFocus', label: 'Life Period Focus',  type: 'string', description: 'The specific period or chapter of life to review (e.g. childhood, my twenties)',         required: 0, placeholder: 'e.g. childhood, my twenties, my first marriage',       sortOrder: 0 },
  { toolId: 'life-review',            name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'dbt-dear-man',           name: 'situation',       label: 'Situation',          type: 'string', description: 'The interpersonal situation to prepare for (e.g. asking for a pay rise)',                 required: 0, placeholder: 'e.g. asking for a pay rise, setting a limit with family', sortOrder: 0 },
  { toolId: 'dbt-dear-man',           name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'positive-data-log',      name: 'coreBelief',      label: 'Core Belief',        type: 'string', description: 'The negative core belief to challenge (e.g. I am incompetent)',                          required: 0, placeholder: 'e.g. I am incompetent, I am unlovable, I am a failure', sortOrder: 0 },
  { toolId: 'positive-data-log',      name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'wise-mind',              name: 'situation',       label: 'Situation',          type: 'string', description: 'The situation to apply Wise Mind to (e.g. deciding whether to leave a relationship)',     required: 0, placeholder: 'e.g. deciding whether to end a relationship',            sortOrder: 0 },
  { toolId: 'wise-mind',             name: 'sessionId',       label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 'strengths-identification', name: 'context',      label: 'Context',            type: 'string', description: 'The situation or challenge to connect strengths to (e.g. rebuilding after redundancy)',   required: 0, placeholder: 'e.g. rebuilding confidence after redundancy',            sortOrder: 0 },
  { toolId: 'strengths-identification', name: 'sessionId',    label: 'Session ID',         type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                   required: 0, placeholder: null,                                                  sortOrder: 1 },
  // Existing tools with template variables — previously missing from paramRows
  { toolId: 'reframing',               name: 'situation',          label: 'Situation',           type: 'string', description: 'The triggering situation — what specifically happened',                                      required: 1, placeholder: 'e.g. my presentation went badly at work',                  sortOrder: 0 },
  { toolId: 'reframing',               name: 'automaticThought',   label: 'Automatic Thought',   type: 'string', description: 'The automatic thought — the interpretation that arose',                                      required: 1, placeholder: 'e.g. I am a failure',                                    sortOrder: 1 },
  { toolId: 'reframing',               name: 'emotions',           label: 'Emotions',            type: 'string', description: 'The emotions and their intensity (e.g. shame 8/10, anxiety 6/10)',                           required: 0, placeholder: 'e.g. shame 8/10, anxiety 6/10',                          sortOrder: 2 },
  { toolId: 'behavioral-activation',   name: 'currentMood',        label: 'Current Mood',        type: 'string', description: 'How the person is feeling right now and over recent days',                                   required: 1, placeholder: 'e.g. very low, no motivation, been in bed most days',    sortOrder: 0 },
  { toolId: 'behavioral-activation',   name: 'recentActivities',   label: 'Recent Activities',   type: 'string', description: 'What activities they have been doing or avoiding lately',                                    required: 0, placeholder: 'e.g. stopped going to the gym, not seeing friends',      sortOrder: 1 },
  { toolId: 'free-association',        name: 'startingPoint',      label: 'Starting Point',      type: 'string', description: 'The word, feeling, memory, or theme to begin from',                                          required: 1, placeholder: 'e.g. my father, the feeling of dread, leaving',           sortOrder: 0 },
  { toolId: 'empty-chair',             name: 'personOrPart',       label: 'Person or Part',      type: 'string', description: 'Who or what is in the empty chair (a person, relationship, or lost object)',                  required: 1, placeholder: 'e.g. my mother, the version of me who left',             sortOrder: 0 },
  { toolId: 'empty-chair',             name: 'situation',          label: 'Unfinished Business', type: 'string', description: 'The unfinished business — what has not been said or resolved',                               required: 1, placeholder: 'e.g. I never said goodbye, I never told her I was angry', sortOrder: 1 },
  { toolId: 'values-clarification',    name: 'lifeArea',           label: 'Life Area',           type: 'string', description: 'The life domain to focus on (e.g. relationships, work, health, creativity)',                  required: 0, placeholder: 'e.g. relationships, work, health — or leave blank to explore broadly', sortOrder: 0 },
  { toolId: 'radical-acceptance',      name: 'situation',          label: 'Situation',           type: 'string', description: 'What the person is struggling to accept',                                                     required: 1, placeholder: 'e.g. my relationship ended, I did not get the job',       sortOrder: 0 },
  { toolId: 'radical-acceptance',      name: 'resistanceLevel',    label: 'Resistance Level',    type: 'string', description: 'Current intensity of resistance to accepting the situation (0–10)',                           required: 0, placeholder: 'e.g. 8',                                               sortOrder: 1 },
  { toolId: 'systematic-desensitization', name: 'fearTarget',      label: 'Fear Target',         type: 'string', description: 'The specific fear or phobia to work with',                                                   required: 1, placeholder: 'e.g. spiders, flying, speaking in public',             sortOrder: 0 },
  { toolId: 'systematic-desensitization', name: 'currentAnxietyLevel', label: 'Anxiety Level',  type: 'string', description: 'Current anxiety when just thinking about the fear (0–10)',                                   required: 0, placeholder: 'e.g. 7',                                               sortOrder: 1 },
  { toolId: 'body-scan',               name: 'duration',           label: 'Duration',            type: 'string', description: 'Duration of the body scan: short (5–8 min), medium (15–20 min), or long (30–40 min)',        required: 0, placeholder: 'short / medium / long',                               sortOrder: 0 },
  { toolId: 'grounding-techniques',    name: 'anxietyLevel',       label: 'Distress Level',      type: 'string', description: 'Current distress or anxiety level (0–10)',                                                    required: 1, placeholder: 'e.g. 8',                                               sortOrder: 0 },
  { toolId: 'externalization',         name: 'problemName',        label: 'Problem Name',        type: 'string', description: 'The name given to the externalised problem (e.g. The Anxiety, The Critic, The Fog)',          required: 1, placeholder: 'e.g. The Anxiety, The Critic, The Fog',                 sortOrder: 0 },
  { toolId: 'externalization',         name: 'situation',          label: 'Current Impact',      type: 'string', description: 'How the problem currently affects daily life',                                                required: 1, placeholder: 'e.g. it tells me I am worthless and stops me trying',    sortOrder: 1 },
  { toolId: 'miracle-question',        name: 'currentChallenge',   label: 'Current Challenge',   type: 'string', description: 'The main challenge or difficulty the person wants to be different',                           required: 1, placeholder: 'e.g. my relationship, my anxiety, feeling directionless', sortOrder: 0 },
  // New tools
  { toolId: 'cognitive-defusion',      name: 'fusedThought',       label: 'Fused Thought',       type: 'string', description: 'The specific thought the person feels most hooked on',                                        required: 1, placeholder: 'e.g. I am a failure, no one likes me, I will make a fool of myself', sortOrder: 0 },
  { toolId: 'cognitive-defusion',      name: 'sessionId',          label: 'Session ID',          type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                        required: 0, placeholder: null,                                                  sortOrder: 1 },
  { toolId: 're-authoring',            name: 'problemName',        label: 'Problem Name',        type: 'string', description: 'Name of the externalised problem (if coming from an externalization session)',                 required: 0, placeholder: 'e.g. The Depression, The Anxiety',                    sortOrder: 0 },
  { toolId: 're-authoring',            name: 'uniqueOutcome',      label: 'Unique Outcome',      type: 'string', description: 'A moment when the problem did not get its way — however small',                               required: 0, placeholder: 'e.g. last Tuesday I pushed back on The Critic and went for a walk', sortOrder: 1 },
  { toolId: 're-authoring',            name: 'sessionId',          label: 'Session ID',          type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                        required: 0, placeholder: null,                                                  sortOrder: 2 },
  { toolId: 'behavioural-experiment',  name: 'prediction',         label: 'Prediction',          type: 'string', description: 'The specific belief or prediction to test (e.g. people will judge me if I speak up)',          required: 1, placeholder: 'e.g. people will think I am incompetent if I ask for help', sortOrder: 0 },
  { toolId: 'behavioural-experiment',  name: 'sessionId',          label: 'Session ID',          type: 'string', description: 'Optional anonymous session ID for continuity tracking',                                        required: 0, placeholder: null,                                                  sortOrder: 1 },
]

db.insert(toolParameters).values(paramRows).onConflictDoNothing().run()
console.log(`Tool parameters: ${paramRows.length} rows`)

// ─── Method categories ────────────────────────────────────────────────────────

const toolCategoryRows = [
  { toolId: 'reframing',                 categoryId: 'anxiety' },
  { toolId: 'reframing',                 categoryId: 'depression' },
  { toolId: 'reframing',                 categoryId: 'self-criticism' },
  { toolId: 'behavioral-activation',     categoryId: 'depression' },
  { toolId: 'free-association',          categoryId: 'inner-conflict' },
  { toolId: 'empty-chair',               categoryId: 'relationships' },
  { toolId: 'empty-chair',               categoryId: 'inner-conflict' },
  { toolId: 'values-clarification',      categoryId: 'meaning' },
  { toolId: 'values-clarification',      categoryId: 'inner-conflict' },
  { toolId: 'radical-acceptance',        categoryId: 'anxiety' },
  { toolId: 'radical-acceptance',        categoryId: 'depression' },
  { toolId: 'systematic-desensitization', categoryId: 'anxiety' },
  { toolId: 'body-scan',                 categoryId: 'anxiety' },
  { toolId: 'body-scan',                 categoryId: 'mindfulness' },
  { toolId: 'grounding-techniques',      categoryId: 'anxiety' },
  { toolId: 'grounding-techniques',      categoryId: 'trauma' },
  { toolId: 'externalization',           categoryId: 'self-criticism' },
  { toolId: 'externalization',           categoryId: 'inner-conflict' },
  { toolId: 'miracle-question',          categoryId: 'meaning' },
  { toolId: 'inner-child',               categoryId: 'trauma' },
  { toolId: 'inner-child',               categoryId: 'self-criticism' },
  { toolId: 'two-chair',                 categoryId: 'inner-conflict' },
  { toolId: 'two-chair',                 categoryId: 'self-criticism' },
  { toolId: 'worry-postponement',        categoryId: 'anxiety' },
  { toolId: 'cost-benefit-analysis',     categoryId: 'inner-conflict' },
  { toolId: 'safe-place',                categoryId: 'anxiety' },
  { toolId: 'safe-place',                categoryId: 'trauma' },
  { toolId: 'self-compassion-break',     categoryId: 'self-criticism' },
  { toolId: 'self-compassion-break',     categoryId: 'mindfulness' },
  { toolId: 'life-review',               categoryId: 'meaning' },
  { toolId: 'dbt-dear-man',              categoryId: 'relationships' },
  { toolId: 'positive-data-log',         categoryId: 'self-criticism' },
  { toolId: 'positive-data-log',         categoryId: 'depression' },
  { toolId: 'wise-mind',                 categoryId: 'inner-conflict' },
  { toolId: 'wise-mind',                 categoryId: 'mindfulness' },
  { toolId: 'strengths-identification',  categoryId: 'depression' },
  { toolId: 'strengths-identification',  categoryId: 'meaning' },
  { toolId: 'cognitive-defusion',        categoryId: 'anxiety' },
  { toolId: 'cognitive-defusion',        categoryId: 'inner-conflict' },
  { toolId: 're-authoring',              categoryId: 'self-criticism' },
  { toolId: 're-authoring',              categoryId: 'meaning' },
  { toolId: 'behavioural-experiment',    categoryId: 'anxiety' },
  { toolId: 'behavioural-experiment',    categoryId: 'depression' },
]

db.insert(toolCategories).values(toolCategoryRows).onConflictDoNothing().run()
console.log(`Tool categories: ${toolCategoryRows.length} rows`)

// ─── Analytics seed ───────────────────────────────────────────────────────────

const toolIds = [
  { id: 'grounding-techniques',       weight: 15 },
  { id: 'reframing',                  weight: 14 },
  { id: 'body-scan',                  weight: 12 },
  { id: 'behavioral-activation',      weight: 10 },
  { id: 'radical-acceptance',         weight: 8  },
  { id: 'values-clarification',       weight: 7  },
  { id: 'worry-postponement',         weight: 6  },
  { id: 'cognitive-defusion',         weight: 5  },
  { id: 'inner-child',                weight: 4  },
  { id: 'two-chair',                  weight: 4  },
  { id: 'therapy-orchestrator',       weight: 4  },
  { id: 'externalization',            weight: 3  },
  { id: 'empty-chair',                weight: 3  },
  { id: 'systematic-desensitization', weight: 2  },
  { id: 'miracle-question',           weight: 1  },
  { id: 're-authoring',               weight: 1  },
  { id: 'behavioural-experiment',     weight: 1  },
]

function weightedTool(rng: () => number): string {
  const total = toolIds.reduce((s, t) => s + t.weight, 0)
  let r = rng() * total
  for (const t of toolIds) {
    r -= t.weight
    if (r <= 0) return t.id
  }
  return toolIds[0].id
}

// Seeded deterministic random so output is stable
let seed = 42
function rng() {
  seed = (seed * 1664525 + 1013904223) & 0xffffffff
  return (seed >>> 0) / 0xffffffff
}

function dtStr(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19)
}

const NOW = new Date('2026-07-04T12:00:00Z').getTime()
const SIX_MO_AGO = new Date('2026-01-04T00:00:00Z').getTime()
const DAY_MS = 86_400_000

// 25 registered users
const userNames = [
  'Emma Lindström', 'Noah Berg', 'Olivia Johansson', 'Liam Eriksson', 'Ava Karlsson',
  'Elijah Svensson', 'Sophia Andersson', 'James Nilsson', 'Isabella Persson', 'Oliver Larsson',
  'Mia Pettersson', 'Lucas Gustafsson', 'Charlotte Olsson', 'Mason Jonsson', 'Amelia Hansson',
  'Ethan Björk', 'Harper Magnusson', 'Aiden Holm', 'Evelyn Lind', 'Sebastian Strand',
  'Luna Åberg', 'Mateo Sundqvist', 'Chloe Henriksson', 'Jack Lindqvist', 'Aria Söderberg',
]

const userRows = userNames.map((name, i) => {
  const dayOffset = Math.floor((i / userNames.length) * 170)
  const createdAt = new Date(SIX_MO_AGO + dayOffset * DAY_MS)
  return {
    id: randomUUID(),
    name,
    email: `${name.toLowerCase().replace(/[åäö]/g, (c: string) => ({ å: 'a', ä: 'a', ö: 'o' }[c] ?? c)).replace(/\s+/g, '.')}@example.com`,
    emailVerified: 1 as unknown as boolean,
    createdAt,
    updatedAt: createdAt,
    role: 'user',
    isAnonymous: false as boolean,
  }
})

db.insert(user).values(userRows).onConflictDoNothing().run()
console.log(`Users: ${userRows.length} rows`)

// 20 anonymous IDs (representing anonymous MCP/web sessions)
const anonIds = Array.from({ length: 20 }, () => `anon_${randomUUID().slice(0, 8)}`)

// Generate toolHistory rows over 6 months with a growth curve
// Day 0-30: ~3/day, 31-60: ~5/day, 61-90: ~7/day, 91-120: ~9/day, 121-150: ~12/day, 151-180: ~15/day
const dailyRates = [
  { days: 30, rate: 3 },
  { days: 30, rate: 5 },
  { days: 30, rate: 7 },
  { days: 30, rate: 9 },
  { days: 30, rate: 12 },
  { days: 31, rate: 15 },
]

const historyRows: {
  id: string
  userId: string | null
  anonymousId: string | null
  toolId: string
  args: string
  result: string
  invokedAt: string
}[] = []

let dayOffset = 0
for (const { days, rate } of dailyRates) {
  for (let d = 0; d < days; d++) {
    const baseMs = SIX_MO_AGO + (dayOffset + d) * DAY_MS
    const count = Math.max(1, Math.round(rate + (rng() - 0.5) * rate * 0.6))
    for (let i = 0; i < count; i++) {
      const minuteOffset = Math.floor(rng() * 14 * 60 + 8 * 60) // 8am-10pm
      const invokedAt = dtStr(baseMs + minuteOffset * 60_000)
      const toolId = weightedTool(rng)
      // 60% authenticated, 40% anonymous
      const isAuth = rng() < 0.6
      const userId = isAuth ? userRows[Math.floor(rng() * userRows.length)].id : null
      const anonymousId = isAuth ? null : anonIds[Math.floor(rng() * anonIds.length)]
      historyRows.push({
        id: randomUUID(),
        userId,
        anonymousId,
        toolId,
        args: JSON.stringify({ situation: 'seed data', sessionId: null }),
        result: JSON.stringify({ success: true }),
        invokedAt,
      })
    }
  }
  dayOffset += days
}

// Insert in chunks of 200 to avoid SQLite limits
for (let i = 0; i < historyRows.length; i += 200) {
  db.insert(toolHistory).values(historyRows.slice(i, i + 200)).onConflictDoNothing().run()
}
console.log(`Tool history: ${historyRows.length} rows across 6 months`)

console.log('\nSeed complete.')
sqlite.close()
