-- Move reframing from TypeScript handler to DB prompt template.
-- The distortion list is embedded in the template itself so the guide
-- is self-contained and editable from the admin dashboard.

UPDATE tools SET prompt = '# Cognitive Reframing Session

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

**Another person''s view:** How might someone who knows and cares about you see this situation?
> "What would they notice that I might be missing?"

**Time:** How will you see this in a week, a month, or a year?
> "Is this thought treating something temporary as though it is permanent?"

**Decatastrophizing:** If the worst-case scenario happened — what would you actually do?
> "Could I cope? Have I handled hard things before?"

---

## Step 4 — Build a Balanced Thought

A balanced thought is not blindly positive. It holds both what is genuinely difficult AND what the fuller evidence shows. Try one of these as a starting point:

> "It''s true that [acknowledge the kernel of truth]… and it''s also true that [add the broader evidence or perspective]."

> "This is genuinely hard because [validate the difficulty]. At the same time, [what the fuller picture shows]."

Write your own version in your own words — it will feel more real that way.

---

## Step 5 — Check In

- How intense does the original emotion feel now, compared to when you started? (0–100%)
- What is one small thing you could carry with you from this reflection?
- Is there anything here that would be worth exploring further — with a therapist, a trusted friend, or in a journal?

---

*This session follows the Cognitive Behavioral Therapy (CBT) thought record framework, grounded in the work of Aaron Beck and Albert Ellis. It is a self-reflection tool and is not a substitute for professional mental health support.*'
WHERE id = 'reframing';
