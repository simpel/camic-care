-- Convert all remaining TypeScript-handler tools to DB prompt templates.
-- After this migration, the .ts handler files can be deleted.

UPDATE tools SET prompt = '# Behavioural Activation Session

## How You''re Feeling Right Now
{{currentMood}}
{{#if recentActivities}}
**What you''ve been doing lately:** {{recentActivities}}
{{/if}}
---

## Why We''re Doing This

When we feel low, we tend to do less. Doing less removes the experiences that normally lift our mood — connection, achievement, pleasure, purpose. That drop in mood makes us want to do even less. This is the depression cycle.

Behavioural Activation breaks the cycle from the outside in: we change what we *do* first, and the mood follows. We don''t wait to feel motivated before acting — we act, and motivation tends to come after.

---

## Step 1 — Notice the Pattern

Think about the past few days. Ask yourself:

- Which activities have I been avoiding or cutting back on?
- What used to give me pleasure, a sense of achievement, or connection that I''m no longer doing?
- Where am I spending most of my time? (Bed? Sofa? Alone?)

Write down two or three things you''ve been doing *less* of since your mood dropped.

---

## Step 2 — Build Your Activity Menu

Choose at least one activity from each category below. These don''t need to be big. Small counts.

**Pleasure** — things that are simply enjoyable
> A warm drink, a walk, music you like, a film, cooking something you enjoy, time in nature

**Achievement** — things that give a sense of accomplishment
> Tidying one area, sending one message you''ve been putting off, finishing something half-done, a small creative task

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

Once you''ve done one activity, add one more the following day. You''re not trying to fix everything at once — you''re rebuilding momentum one action at a time.

Over a week, aim for:
- At least one pleasure activity per day
- At least one achievement activity per day
- At least one social contact every two to three days

---

*This session follows the Behavioural Activation model developed by Peter Lewinsohn and refined by Christopher Martell. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'behavioral-activation';

UPDATE tools SET prompt = '# Body Scan

{{#eq duration "short"}}This is a 5–8 minute body scan. Move through each region steadily, spending 20–30 seconds in each area.{{/eq}}
{{#eq duration "long"}}This is a 30–40 minute body scan. Spend several minutes in each region, returning whenever the mind wanders.{{/eq}}
{{#if duration}}{{#eq duration "medium"}}This is a 15–20 minute body scan.{{/eq}}{{/if}}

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

Bring your attention to the soles of your feet. Notice the temperature, the texture of whatever they''re resting against, any tingling, pulsing, or numbness. Move slowly up through the ankles, calves, shins, and knees. Whatever you find, acknowledge it without judgment.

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

*This session is based on the Body Scan practice developed by Jon Kabat-Zinn as part of Mindfulness-Based Stress Reduction (MBSR). It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'body-scan';

UPDATE tools SET prompt = '# Empty Chair Session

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

- *"What I''ve never told you is…"*
- *"What I needed from you that I didn''t get was…"*
- *"I''ve been carrying _____ because of what happened between us."*
- *"I''m angry / hurt / afraid / sad because…"*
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

If this has opened something very large — grief, rage, or a memory you weren''t expecting — it may be worth exploring this with a trained Gestalt or humanistic therapist.

---

*This session is based on the Empty Chair technique developed by Fritz Perls within Gestalt therapy. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'empty-chair';

UPDATE tools SET prompt = '# Externalization Session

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

But let''s make it more vivid. Answer these questions as if describing a character or an entity, not a diagnosis:

**What does {{problemName}} look like, if you imagine it as something with a form?**
> (It might be a shadow, a fog, a voice, a weight, a particular colour, a creature — whatever feels right to you)

**What does {{problemName}} say to you? What is its favourite line?**
> e.g. "You''ll never be enough." / "Don''t try, you''ll fail." / "Everyone is judging you."

**What does {{problemName}} want? What is it trying to do to your life?**
>

**What conditions does {{problemName}} like best — what makes it stronger?**
> e.g. Isolation, exhaustion, comparison, certain situations, certain people

---

## Part 2 — Mapping {{problemName}}''s Influence

Let''s trace how **{{problemName}}** has been operating in your life.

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
Qualities, things you''ve survived, things you care about.
>

**When is {{problemName}} weakest? What makes it lose its grip, even briefly?**
>

---

## Part 4 — Unique Outcomes

These exceptions — moments when **{{problemName}}** did not win — are called *unique outcomes* in Narrative Therapy. They are the seeds of an alternative story.

Choose one of the exceptions you named above. It doesn''t have to be dramatic.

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

*This session is based on Externalization, developed by Michael White and David Epston within Narrative Therapy. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'externalization';

UPDATE tools SET prompt = '# Free Association Session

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

Now: what comes immediately after? Don''t think about it. Don''t decide. Just notice what appears — and write it down, or say it aloud.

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

**Strong reactions** — sudden laughter, tears, heat, a feeling of *that''s nothing* (especially when it clearly is something).

---

## Reflecting on What Emerged

When you feel ready to pause, sit with what came up:

1. **What surprised you most?** What appeared that you weren''t expecting?
2. **What did you keep almost-saying but redirect?** What was the edge you kept circling?
3. **What themes kept returning?** A person, a time, a feeling, a situation?
4. **What is the feeling you''re left with now — in your body?**

There is no right answer. The material belongs to you. This session does not interpret it for you — interpretation is your work, often over time.

---

## A Closing Thought

Free association is not about solving anything in a single session. It is about creating a space where the parts of your inner life that normally stay out of view are allowed, briefly, to move. What you have surfaced may become clearer over days and weeks — in dreams, in conversations, in moments of stillness.

If significant material has emerged that feels too large to hold alone, this is a good sign that working with a trained psychodynamic or psychoanalytic therapist would be valuable.

---

*This session is based on the technique of free association introduced by Sigmund Freud as the foundational method of psychoanalysis. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'free-association';

UPDATE tools SET prompt = '# Grounding Techniques

**Your current anxiety level:** {{anxietyLevel}}/10

---

## Why Grounding Works

When anxiety rises, the body''s threat response system activates — heart rate increases, breathing becomes shallow, the mind narrows onto the perceived danger. Grounding interrupts this by redirecting attention to concrete sensory and physical experience in the present moment.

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

*This session draws on techniques from Somatic Experiencing (Peter Levine), Polyvagal Theory (Stephen Porges), and trauma-informed stabilisation practice. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'grounding-techniques';

UPDATE tools SET prompt = '# Miracle Question Session

## What You''re Currently Dealing With
{{currentChallenge}}

---

## The Miracle Question

I''m going to ask you a question that may seem unusual. Take your time with it — don''t rush toward an answer. Let yourself really imagine it.

---

> **Suppose that tonight, while you are asleep, a miracle happens. The miracle is that the problem you''ve been dealing with — *{{currentChallenge}}* — is solved. Not partially, not managed, but genuinely resolved.**
>
> **But because you were asleep, you don''t know the miracle has happened.**
>
> **When you wake up tomorrow morning, what would be the first small sign that something is different? What would you notice first?**

Take your time. Write or say whatever comes.

---

## Going Deeper Into the Miracle

Now let''s build the picture in more detail.

**When you first wake up — what''s different?**
> (Something small and specific: how you feel in your body, what your first thoughts are, what you do or don''t do in the first few minutes)

**As you move through your morning — what''s different?**
> (How do you get ready? What do you have for breakfast? How do you feel about the day ahead?)

**The first conversation you have — what''s different about it?**
> (Who are you speaking to? What do you say? How do they respond? What do they notice about you?)

**By midday — what are you doing that you''re not doing now?**
>

**What would the people closest to you notice about you on this day-after-the-miracle?**
>

**What would you notice about *yourself* that would tell you — this is not a normal day?**
>

---

## Part 2 — Looking for Exceptions

Here''s the thing: miracles rarely come from nowhere. Often the seeds of the solution already exist.

Think about your answers above — the version of you in the miracle.

**When, even briefly, have you already been a little like that person?**
Think carefully. It doesn''t need to be dramatic or complete. A moment, an hour, a day when things were slightly better than usual.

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

**What''s one thing you could do in the next 24 hours that might move you one point in that direction?**
>

---

## Part 4 — Your Next Small Step

Choose one small, specific, achievable action from your reflection above.

> **I will:** ___________________
> **When:** ___________________

This step doesn''t solve everything. It doesn''t need to. It is simply a move in the direction of the life you described in the miracle — and that is enough.

---

*This session is based on the Miracle Question developed by Steve de Shazer and Insoo Kim Berg within Solution-Focused Brief Therapy (SFBT). It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'miracle-question';

UPDATE tools SET prompt = '# Radical Acceptance Session

## What You''re Struggling to Accept
{{situation}}

{{#if resistanceLevel}}**Current resistance level:** {{resistanceLevel}}/10
{{/if}}
---

## What Radical Acceptance Is — and Is Not

**Radical Acceptance is not:**
- Approving of what happened
- Agreeing that it was okay or fair
- Giving up or resigning yourself to a bad situation
- Saying it doesn''t matter or doesn''t hurt

**Radical Acceptance is:**
- Fully acknowledging that something has happened — that this is reality, right now
- Stopping the fight with what *is* in order to respond to what *is*, rather than what you wish were true
- The recognition that suffering comes not only from pain, but from our *resistance* to pain

Pain is inevitable in life. Suffering is pain multiplied by resistance.

The formula: **Suffering = Pain × Non-Acceptance**

When we rail against reality — "this shouldn''t be happening," "it''s not fair," "I can''t accept this" — we add a second layer of suffering on top of the first. Radical Acceptance removes the second layer. It does not remove the pain.

---

## The Recognition Step

Before acceptance is possible, we have to be precise about *what* we are resisting.

Look at your situation:
> *{{situation}}*

What specifically are you refusing to accept? Try to name it as concretely as possible:

- Is it that this *happened at all*?
- Is it that it happened *to you*?
- Is it that other people don''t see it the way you do?
- Is it that *you* acted in a way you didn''t want to?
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
> *(Adapted from Kristin Neff''s self-compassion practice)*

---

## After the Session

Radical Acceptance is rarely a one-session event. You may accept something, and then find yourself unaccepting it an hour later. This is normal. Each turn back is not a failure; it is the practice.

Notice over the next few days: are there moments where the fighting softens, even briefly? Those moments are the practice working.

---

*This session is based on Radical Acceptance, a core DBT (Dialectical Behaviour Therapy) skill developed by Marsha Linehan. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'radical-acceptance';

UPDATE tools SET prompt = '# Systematic Desensitisation Session

## Your Fear Target
{{fearTarget}}

{{#if currentAnxietyLevel}}**Current anxiety when thinking about it:** {{currentAnxietyLevel}}/10
{{/if}}
---

## How Anxiety Is Learned — and Can Be Unlearned

Anxiety is a protective system. At some point, your nervous system learned to associate **{{fearTarget}}** with danger. The response — racing heart, tension, urge to escape — is your body trying to protect you.

The problem is that the association was learned, which means it can be *unlearned*. This is what Systematic Desensitisation does: it pairs the feared stimulus with deep relaxation, repeatedly, until the fear response weakens.

**The key principle:** You cannot be deeply relaxed and highly anxious at the same time. Relaxation and anxiety are physiologically incompatible. We use that fact deliberately.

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
- **Real-life exposure** (in vivo) follows the same hierarchy once you''ve completed it imaginally. Move to real-life only when your imaginal hierarchy is complete.

If your fear is severe, clinically debilitating, or involves trauma, this self-guided approach should be supplemented with a trained CBT or exposure therapist.

---

*This session is based on Systematic Desensitisation developed by Joseph Wolpe, and is a foundational technique of behavioural therapy. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'systematic-desensitization';

UPDATE tools SET prompt = '# Values Clarification Session

## Focus Area
{{#if lifeArea}}Exploring values in the area of **{{lifeArea}}**.{{/if}}

---

## Values, Goals, and Rules — What''s the Difference?

Before we begin, a distinction that matters:

**Values** are directions, not destinations. They describe *how you want to move through life* — with courage, with kindness, with creativity, with honesty. You can never fully arrive at a value; you can only act in accordance with it, or not.

**Goals** are outcomes — things you can achieve and then tick off. Finishing a degree. Finding a partner. Getting fit. Goals are useful, but they don''t replace values. Once the goal is reached, what remains?

**Rules** are the "shoulds" we''ve absorbed — from family, culture, fear, or past pain. They often masquerade as values but feel compulsory, rigid, and shameful when broken. Rules say *"I must."* Values say *"I care about."*

This session is about values — not what you think you *should* care about, but what you *genuinely* do.

---

## Part 1 — Explore What Matters

Answer these questions honestly. There are no right answers. Write whatever arrives first.

**1. When do you feel most alive?**
Not just happy — *alive*. What are you doing, who are you with, what are you like in those moments?

**2. Think of someone you deeply admire — real or fictional.**
What qualities do they have that move you? (These qualities often point toward your own values.)

**3. Imagine you''re at the end of your life, looking back.**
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

A value you''re not acting on is still a value — but it''s also a source of low-level pain. Noticing the gap between values and behaviour (without self-judgment) is the first step toward closing it.

---

## Part 4 — One Committed Action

Choose the value that feels most alive or most neglected right now.

Name one small, specific, concrete action you could take in the next 48 hours that would be an expression of that value — even a tiny one.

> **Value:** ___________________
> **Action:** ___________________
> **When:** ___________________

This is not a goal to achieve. It is a step taken *because it matters to you* — regardless of outcome.

---

*This session is based on the Values Clarification process in Acceptance and Commitment Therapy (ACT), developed by Steven Hayes. It is a self-reflection tool and not a substitute for professional mental health support.*'
WHERE id = 'values-clarification';
