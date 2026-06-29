-- Migration 0006: Guide templates, session metadata, and method_parameters

-- Extend methods table
ALTER TABLE methods ADD COLUMN guide TEXT;
ALTER TABLE methods ADD COLUMN intensity TEXT;
ALTER TABLE methods ADD COLUMN session_phase TEXT;
ALTER TABLE methods ADD COLUMN mcp_description TEXT;
ALTER TABLE methods ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;

-- New table for per-tool parameter definitions
CREATE TABLE IF NOT EXISTS method_parameters (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  method_id   TEXT    NOT NULL REFERENCES methods(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL,
  label       TEXT    NOT NULL,
  type        TEXT    NOT NULL DEFAULT 'string',
  description TEXT,
  required    INTEGER NOT NULL DEFAULT 0,
  placeholder TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_method_params_method ON method_parameters(method_id);

-- ─── Seed 11 new therapy methods ─────────────────────────────────────────────

INSERT OR IGNORE INTO methods (id, name, school, headline, concept, how_it_works, when_to_use, use_cases, example_prompts, guide, intensity, session_phase, mcp_description, not_suitable_when) VALUES
(
  'inner-child',
  'Inner Child Work',
  'Psychodynamic',
  'Meet the part of you that still carries old wounds — with understanding, not judgment.',
  'Inner child work is a psychodynamic and humanistic practice that involves making contact with younger, vulnerable parts of oneself — the child or adolescent who formed beliefs about safety, lovability, and worth in response to early experiences they could not fully process. Drawing on John Bradshaw''s popularisation of inner child concepts and on object-relations theory (Winnicott, Fairbairn), the approach holds that unmet attachment needs and early relational wounds do not disappear as we age; they remain as implicit patterns — emotional reactions, relational behaviours, and somatic responses — that play out in adult life.

Modern trauma-informed and parts-based approaches (including IFS, developed by Richard Schwartz) have deepened this framework, understanding the inner child not as a metaphor but as a genuinely distinct mode of experiencing the self — one that can be accessed, listened to, and eventually reparented by the adult.

The goal is not to analyse the past but to offer the younger part a corrective relational experience: to be seen, heard, and accompanied in a way that was not available at the time.',
  'The session begins with grounding to help the person arrive in a regulated state. The person is then guided to invite an image of their younger self to come to mind — a particular age, or a time they know was difficult. The facilitator helps the person notice what the child looks and feels like without pushing for interpretation. Contact is made: the adult part speaks to the child part, offering presence and listening. The child is invited to express what they have been carrying, what they have believed about themselves. The adult offers what the child needed: acknowledgment, safety, truth about what happened. The facilitator helps the person stay in the experience rather than narrating about it. The session closes with a sense of the adult''s continued availability to this younger part.',
  '["You notice you react emotionally in ways that feel younger or out of proportion to the situation","You carry deep beliefs about being unlovable, too much, not enough, or fundamentally flawed","You struggle to offer yourself the compassion you would readily give a child","You have a history of difficult early experiences that feel unresolved","You want to understand where your core emotional patterns came from","You feel disconnected from or contemptuous of your own vulnerability"]',
  '["A person in their forties who collapses into shame whenever they make a mistake, just as they did as a child","Someone who realises they have never grieved what was missing in their childhood","A person whose inner critic sounds exactly like a parent who belittled them","Someone who notices they always abandon their own needs when others are distressed"]',
  '["I want to do some inner child work around the shame I carry","Help me make contact with the part of me that still feels like a scared child","There''s a younger part of me that never felt safe — I''d like to work with that"]',
  '## Inner Child Work Session

{{#if woundTheme}}
**Today''s focus:** {{woundTheme}}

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

What would you say to someone else''s child who had experienced exactly this?

### Offering Presence

Now let the adult you are today move toward this younger part in your imagination. You do not need to fix anything or explain anything. You only need to be present.

What does this child need most right now — to be heard, to be held, to be told something true?

Offer that. Let the moment breathe. Notice what shifts in your body as you do.

### Completing the Contact

Before you return fully to the present, is there anything your younger self wants you to remember?

What do you want this child to know about who you have become — and about what you now understand that they could not?

---

*Inner child work often continues to unfold over the hours and days after a session. Be gentle with yourself. What arose today is information — not something you need to resolve immediately.*',
  'high',
  'intervention',
  'Guides a session of inner child work: making contact with a younger, vulnerable part of the self, listening to what that part has been carrying, and offering the presence and care that was missing at the time. Use when a person carries deep early wounds, shame, or patterns that feel rooted in childhood experience.',
  'Active dissociation, severe trauma without stabilisation, or acute crisis states'
),
(
  'two-chair',
  'Two-Chair Dialogue',
  'Humanistic',
  'Give both sides of yourself a voice — and discover what they actually need from each other.',
  'Two-chair dialogue is a core technique of Gestalt therapy and Emotion-Focused Therapy (EFT), developed by Fritz Perls and subsequently adapted by Leslie Greenberg and colleagues. It is used to work with internal conflict — particularly the conflict between a self-critical or demanding part and the part of the self that receives that criticism.

The technique externalises what is normally a hidden internal process: by placing each part in a separate, physical chair and asking the person to speak from each position in turn, it transforms abstract self-criticism into a live dialogue that can be witnessed, interrupted, and changed. Research by Greenberg and colleagues has demonstrated that two-chair work produces significant resolution of internal conflict and self-criticism, and is more effective than purely reflective or cognitive approaches for this class of difficulty.

The underlying principle is that transformation happens through full emotional contact with both sides — not through intellectual understanding of the conflict. When the person can genuinely speak from the critic''s position and genuinely respond from the receiving position, something new becomes possible.',
  'The facilitator begins by helping the person identify the critical or demanding voice and characterise it — its tone, its words, who it sounds like. One chair is designated for the critic, one for the receiving self. The person begins in their own chair and is invited to speak as the critic — fully, without censoring. They then shift to the other chair and respond as the part that receives the criticism. The facilitator tracks emotional shifts, helps each part speak more deeply and fully, and looks for moments where the critic''s underlying positive intention can be heard, and where the receiving part can assert its needs. The dialogue continues until there is a felt shift — often a softening of the critic, or a new sense of self-assertion in the receiving part.',
  '["You have a harsh, relentless inner critic that makes you feel worthless or inadequate","You are in conflict with a part of yourself — a demanding, fearful, or self-protective part","You want to understand where your self-criticism comes from","You feel caught between competing impulses — one pushing you to do more, one needing rest","You have an internal voice that sounds like a specific person from your past","You find yourself collapsing into shame or shrinking under internal pressure"]',
  '["A person whose inner critic says they are lazy every time they rest","Someone whose self-critical voice sounds exactly like a critical parent","A person who is in conflict between a part that wants to leave a situation and a part that insists they must stay","Someone who shuts down emotionally whenever they make a mistake, unable to respond to themselves with any warmth"]',
  '["I have a really harsh inner critic — can we do a two-chair dialogue?","Help me work with the part of me that says I''m never good enough","I want to do the two-chair technique with the side of me that''s always pushing and the side that''s exhausted"]',
  '## Two-Chair Dialogue Session

{{#if criticTheme}}
**Focus:** The critic voice around {{criticTheme}}

{{/if}}
### Setting the Stage

Two-chair work creates a structured dialogue between parts of yourself — most commonly, a critical or demanding voice and the part that receives its pressure. By giving each part a separate chair and a distinct voice, you can hear both more clearly and begin to find a new relationship between them.

Take a moment to settle. Notice your body in the chair you''re sitting in now.

### Identifying the Critic

Bring to mind the critical or demanding inner voice — the one that tells you what you''ve done wrong, what you should be, or why you''re not enough.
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
- Does the critic''s tone change when genuinely challenged?
- Is there a more caring version of the critic''s concern underneath the harshness?
- What does the criticised part most need?

### Finding What Shifts

What has changed through this dialogue — even slightly?

What do you understand now about this inner conflict that you could not see before?

What would a healthier version of this internal relationship sound and feel like?

---

*Two-chair work externalises what has been happening silently inside. What you have given voice to today is real — and can continue to develop in the days ahead.*',
  'high',
  'intervention',
  'Facilitates a structured two-chair dialogue between a person''s inner critic and the part of them that receives the criticism. Helps people externalise and work through harsh self-judgment, internal conflict, and the gap between what a demanding inner voice says and what the person actually needs. Based on Gestalt and Emotion-Focused Therapy principles.',
  'Active psychosis, severe dissociation, or when the person is in acute crisis'
),
(
  'worry-postponement',
  'Worry Postponement',
  'CBT',
  'Schedule your worry — so it stops scheduling you.',
  'Worry postponement is an evidence-based CBT technique for managing chronic, generalised worry. It was developed as part of the treatment protocol for Generalised Anxiety Disorder (GAD) and is grounded in research by Borkovec, Hazlett-Stevens, and colleagues on the nature and function of worry.

The technique addresses a paradox at the heart of worry management: attempts to suppress worry directly (telling yourself not to worry) typically increase its frequency through the rebound effect. Postponement sidesteps this by neither engaging with the worry nor suppressing it, but redirecting it to a scheduled time — working with, rather than against, the mind''s tendency to return to unresolved concerns.

Research shows that people who use worry postponement report both a reduction in total time spent worrying and an increase in sense of control over the worry process. Many also find that a significant proportion of worries feel less urgent or resolve themselves by the time the scheduled period arrives.',
  'The person identifies a specific 20–30 minute window each day (the "worry period"), at the same time and in the same location, ideally not close to bedtime. Whenever a worry arises outside this window, the person notices it, briefly acknowledges it (rather than suppressing it), and deliberately postpones engaging with it until the designated time. During the worry period itself, the person engages deliberately with their worries, categorising each as either solvable (can take concrete action) or unsolvable (cannot control the outcome), and responds accordingly. This transforms diffuse background anxiety into a contained, manageable process.',
  '["You worry persistently throughout the day and find it difficult to focus on anything else","Your worry feels automatic, intrusive, and hard to interrupt","You have tried telling yourself to stop worrying and found it makes things worse","You want a concrete strategy for managing worry that works with your mind rather than against it","You notice that most of your worries are about things that either resolve themselves or are outside your control","You want to reclaim mental space during your day without suppressing your concerns entirely"]',
  '["A person who lies awake worrying about things they cannot resolve in the middle of the night","Someone who notices their mind running a constant background worry loop while at work","A person who has tried relaxation and mindfulness for worry but finds their mind too active to settle","Someone who worries about the same things repeatedly without ever reaching resolution"]',
  '["I worry constantly and can''t seem to turn it off — help me with worry postponement","Can we set up a worry postponement schedule? I need to contain my anxiety","I spend hours a day worrying. Help me use the postponement technique"]',
  '## Worry Postponement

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
You''ve identified your worry as tending toward {{worryStyle}}. Knowing your pattern helps you catch the worry faster when it appears.
{{/if}}

### The Postponement Phrase

Whenever a worry arises outside your scheduled period, use this three-step response:

1. **Notice**: *"I notice I''m worrying about ________."*
2. **Acknowledge**: *"This feels important to me."*
3. **Postpone**: *"I''ll give this my full attention at [time]. Right now, I''m returning to ________."*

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

*This technique typically takes one to two weeks to show its full effect. The worry may feel very insistent at first — that is the anxiety''s habit, not evidence that the postponement will fail. Stay consistent.*',
  'low',
  'intervention',
  'Teaches the worry postponement technique for managing chronic, generalised worry: scheduling a daily designated worry period and practising postponing worry to that window when it arises at other times. Evidence-based for GAD. Simple, practical, and effective.',
  NULL
),
(
  'cost-benefit-analysis',
  'Cost-Benefit Analysis',
  'CBT',
  'See the full picture of a decision or behaviour — before you decide what to do.',
  'Cost-benefit analysis (CBA) in a therapeutic context is a structured CBT technique for examining ambivalence, persistent behaviours that cause harm, or decisions where competing considerations are in conflict. It was developed as part of cognitive therapy for mood disorders and is used extensively in motivational interviewing-informed CBT.

The underlying insight is that people often remain stuck not because they lack intelligence or willpower, but because they have genuinely competing motivations that they have never examined clearly at the same time. A behaviour may cause significant harm and also provide genuine comfort, avoidance of a more painful state, or a sense of control. Without seeing all of this together, the person cannot make an informed choice.

CBA does not produce a simple arithmetic answer. Its power lies in making the implicit explicit — in surfacing the full range of considerations, including the emotional and relational costs and benefits that rational analysis tends to overlook, and in bringing them into conscious awareness where they can be weighed against values and long-term goals.',
  'The person identifies the behaviour, decision, or belief to be examined. A four-quadrant grid is constructed: advantages and disadvantages of doing/continuing, and advantages and disadvantages of not doing/stopping. The person works through each quadrant in turn, generating as many considerations as possible without filtering. Items are then weighted for importance — not all considerations carry equal significance. The completed analysis is reviewed: what patterns emerge? What considerations had been overlooked or minimised? What does the person''s wisest self make of the full picture? The facilitator helps the person distinguish short-term and long-term considerations, and notice where fears, rather than genuine values, are driving the analysis.',
  '["You are ambivalent about changing a behaviour and can''t seem to commit in either direction","You keep doing something that causes harm but also seems to serve a function","You are facing a significant decision and want to examine all the considerations before choosing","You have been approaching a problem purely logically and want to include the emotional and relational dimensions","You feel paralysed by a decision and want to see all the factors simultaneously","You want to understand why you keep making the same choice despite knowing its costs"]',
  '["A person who wants to stop drinking but keeps coming back to the ways alcohol helps them relax and connect","Someone trying to decide whether to leave a long-term relationship they know is unhealthy","A person whose avoidance behaviour is maintaining their anxiety but also protecting them from situations that feel unbearable","Someone who has been procrastinating on an important task and wants to understand what the procrastination is doing for them"]',
  '["Help me do a cost-benefit analysis of staying in my current job","I want to examine the pros and cons of stopping a behaviour that''s causing problems","Can we do a full cost-benefit analysis? I need to see the whole picture before I decide"]',
  '## Cost-Benefit Analysis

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

Not all considerations carry equal weight. Look at what you''ve written and ask:

Which items feel most important when you sit with them — not just logically, but in terms of who you want to be and what you value?

Are there any items that surprise you? Any you had been underweighting or dismissing?

### Short-Term vs Long-Term

Is there a gap between what serves you in the short term and what serves you over time?

Which considerations reflect genuine values, and which reflect fears or habits?

### The Whole Picture

What does the completed analysis tell you that you had not fully seen before?

If your wisest, most grounded self looked at this grid, what would they say?

---

*CBA is not about finding an obvious answer — if the answer were obvious you would not need the exercise. It is about making the complexity visible enough that your choice is genuinely informed.*',
  'medium',
  'exploration',
  'Guides a structured four-quadrant cost-benefit analysis of a decision, behaviour, or belief: advantages and disadvantages of both options examined together, then weighted against values. Use when someone is ambivalent, stuck, or needs to see the full picture before deciding.',
  NULL
),
(
  'safe-place',
  'Safe Place Visualisation',
  'Somatic',
  'Build an inner refuge you can return to whenever you need steadiness.',
  'Safe place (also called "calm place") visualisation is a foundational resource-building technique used in EMDR, trauma therapy, somatic approaches, and as a standalone stabilisation tool. It was developed partly within the EMDR protocol by Francine Shapiro and has been incorporated into numerous trauma-informed treatment frameworks.

The technique asks the person to develop a vivid internal experience of a place — real or imagined — where they feel completely safe, peaceful, and at ease. This experience, once established, serves as an internal anchor: a mental and physical resource that can be accessed in moments of distress, hyperarousal, or anxiety.

Unlike techniques that process difficult material, safe place is a resource technique: it builds capacity rather than working through trauma. From a neuroscience perspective, the repeated activation of the calm, safe-feeling state helps regulate the autonomic nervous system and provides an embodied alternative to the threat response. The more the place is visited in states of calm, the more reliably it becomes accessible in moments of need.',
  'The person is guided to find a comfortable position and close their eyes. They are invited to imagine or remember a place where they feel completely safe and at ease — this can be a real place from memory or an entirely imagined one. The facilitator then guides them to enrich the experience through each sense: what they see, hear, feel physically, smell, and the general atmosphere. The person is invited to notice where the sense of safety registers in the body and to allow it to deepen and expand. A word or short phrase is chosen to capture the experience, and a physical anchor (a touch or gesture) is paired with the word and the felt sense. The anchor is practised several times to strengthen the association.',
  '["You want to develop an internal resource for managing anxiety or distress","You are about to engage in more activating therapeutic work and want a place to return to","You struggle with hyperarousal or feeling unsafe in your body","You want to practise a simple, reliable calming technique you can use anywhere","You are beginning trauma processing work and need a stabilisation resource first","You feel chronically tense or on edge and want a reliable way to access calm"]',
  '["A person beginning EMDR who needs to establish a safe place before processing traumatic material","Someone who experiences panic and wants a vivid, practised alternative to the panic state","A person with chronic anxiety who wants a reliable internal resource they can turn to quickly","Someone recovering from trauma who wants to practise experiencing safety in their body"]',
  '["Help me create a safe place visualisation I can use when I''m anxious","Guide me through building a safe place — I want something to return to when things get overwhelming","I need a calming resource before we start the deeper work. Let''s do a safe place"]',
  '## Safe Place Visualisation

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

*Practise visiting your safe place daily this week — not only when you need it, but when you are already calm. This strengthens the anchor so it is available when it matters most.*',
  'low',
  'opening',
  'Guides the creation of a vivid internal safe place as a stabilisation and resource-building technique. The person finds, enriches, and anchors a place of calm and safety through all five senses, then pairs it with a word and a physical touch for quick access. Use before deeper work or when someone needs a reliable calming resource.',
  'Active psychosis or severe dissociation where visualisation may be destabilising'
),
(
  'self-compassion-break',
  'Self-Compassion Break',
  'Mindfulness',
  'Offer yourself the kindness you would give a good friend — precisely when you feel least like it.',
  'The self-compassion break is a brief structured practice developed by Kristin Neff, whose research at the University of Texas established self-compassion as a robust psychological construct with strong associations with wellbeing, resilience, and reduced psychopathology. Neff''s work, building on Buddhist mindfulness traditions and Carl Rogers'' concept of unconditional positive regard, identifies three core components of self-compassion: mindfulness (acknowledging pain without over-identifying with it), common humanity (recognising that suffering is a shared human experience rather than evidence of personal failure), and self-kindness (actively offering oneself care rather than judgment).

The practice is deliberately brief — it can be completed in three to five minutes — making it accessible in the difficult moments when it is most needed. Research shows that self-compassion reduces shame, self-criticism, and emotional avoidance, while increasing motivation, emotional resilience, and willingness to acknowledge mistakes without becoming overwhelmed by them. Crucially, self-compassion is not self-pity (which is self-focused and isolating) or self-indulgence, but an honest and warm orientation toward one''s own suffering.',
  'The facilitator guides the person through three sequential steps. First, mindfulness: acknowledging the difficulty or pain directly and without suppression, naming what is true. Second, common humanity: placing the personal difficulty in the context of universal human experience — recognising that this kind of pain, struggle, or failure is part of what it means to be human, not a sign that something is uniquely wrong. Third, self-kindness: actively offering oneself the kind of caring response one would offer to a close friend in the same situation — through words, through a comforting physical gesture (such as a hand on the heart), or through a felt sense of warmth directed inward. Each step involves both a cognitive and a somatic component.',
  '["You are in a moment of self-criticism, shame, or harsh self-judgment","You have made a mistake and are struggling to respond to yourself with any kindness","You are experiencing pain, loss, or difficulty and feel alone in it","You want to build a practice of self-compassion to draw on in difficult moments","You find it much easier to be kind to others than to yourself","You are exhausted by the effort of meeting your own internal demands"]',
  '["A person who has just made an error at work and is spiralling into shame","Someone who has relapsed after a period of recovery and is attacking themselves","A person going through grief or loss who feels guilty about still struggling","Someone whose inner critic has been particularly active and they want to interrupt it with something warmer"]',
  '["I''m being really hard on myself right now — can we do a self-compassion break?","Help me practise self-compassion. I never know how to be kind to myself","I want to try the three-component self-compassion practice"]',
  '## Self-Compassion Break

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

*The self-compassion break can be completed in under three minutes. Its power comes from repetition — using it in small difficulties so it is reliably available in larger ones.*',
  'low',
  'consolidation',
  'Guides a brief three-component self-compassion practice: acknowledging pain with mindfulness, recognising common humanity, and offering self-kindness. Based on Kristin Neff''s self-compassion model. Use when someone is in self-criticism, shame, or difficulty and needs to interrupt harsh self-judgment with genuine warmth.',
  NULL
),
(
  'life-review',
  'Life Review',
  'Humanistic',
  'Look back with fresh eyes — find the meaning, the patterns, and what still needs tending.',
  'Life review is a structured reflective practice with roots in humanistic, existential, and gerontological psychology. It was developed in part from Erik Erikson''s concept of ego integrity versus despair — the developmental task of later life that involves making sense of one''s history and accepting it. Robert Butler''s seminal 1963 paper "The Life Review" gave the process clinical form, and it has since been developed into structured interventions for depression, grief, life transitions, and personal meaning-making.

Life review involves deliberately returning to significant periods of one''s past to examine them with new eyes — not to rewrite history, but to find meaning in it, understand how patterns developed, and integrate experiences that may have been left unexamined or that are still shaping behaviour in ways that are no longer useful.

From an existential perspective, life review serves the function of coherence-making: helping a person construct or reconstruct their narrative in a way that feels meaningful and continuous, even — especially — when significant parts of it have been painful, confusing, or marked by loss.',
  'The person chooses a particular period of life — a decade, a phase defined by a relationship or role, or a time defined by specific events. They are invited to allow significant memories, moments, or turning points from this period to arise — not forcing the "important" ones, but trusting what surfaces. These moments are explored in some depth: what happened, what was felt, what was done, what was learned. The facilitator helps the person look for patterns across the period: what the person was reaching toward, what they were avoiding, what they believed about themselves at the time, what it cost them and what it gave them. The work moves toward meaning: what can be understood now about this period that the person could not see then, and what remains unfinished.',
  '["You are at a significant life transition — a retirement, a major loss, a milestone — and want to make sense of your path","You feel disconnected from your own story and want to find the thread running through it","You carry a particular period of life that feels unexamined, unresolved, or hard to make sense of","You want to understand where your core patterns come from and how they formed","You are struggling to find meaning or continuity in your life experience","You want to explore your history as a source of strength and understanding rather than as something to overcome"]',
  '["A person entering retirement who finds themselves looking back at their working life and wondering what it all meant","Someone in their forties who keeps repeating the same relationship pattern and wants to trace it back to its origins","A person who has never fully processed a difficult period of childhood or adolescence","Someone facing a significant loss who wants to find their own story of resilience and continuity"]',
  '["I want to do a life review of my twenties — I think a lot started there","Help me look back at my relationship with my father and find what''s still unresolved","I want to understand the thread running through my life so far — can we do a life review?"]',
  '## Life Review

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

*Life review often surfaces things that have been carried quietly for a long time. Be gentle with what arises, and give it space to settle over the coming days.*',
  'medium',
  'exploration',
  'Guides a structured life review of a specific period: finding significant moments, examining patterns, understanding the beliefs and costs of that time, and making meaning of it from the present. Based on humanistic and existential approaches to reminiscence and narrative coherence.',
  NULL
),
(
  'dbt-dear-man',
  'DEAR MAN',
  'DBT',
  'Ask for what you need — clearly, confidently, and with the best chance of being heard.',
  'DEAR MAN is a structured interpersonal effectiveness skill from Dialectical Behaviour Therapy (DBT), developed by Marsha Linehan. It is one of the core skills taught in the Interpersonal Effectiveness module of DBT, designed to help people communicate their needs, make requests, and set limits in a way that is clear, direct, and respectful — while maximising the likelihood that they will be heard and that their needs will be met.

The skill addresses a common interpersonal challenge: most people either avoid asking for what they need (and feel resentful or unseen) or ask in ways that are aggressive, unclear, or emotionally charged (and damage the relationship or reduce the chance of getting what they''re asking for). DEAR MAN provides a middle path: assertive, respectful, and emotionally regulated communication.

DEAR MAN is particularly valuable for people who have difficulty with interpersonal effectiveness due to emotional dysregulation, fear of conflict, fear of rejection, or a history of having their needs dismissed or punished. It can be used to prepare for difficult conversations in advance or recalled in the moment.',
  'The facilitator explains the DEAR MAN acronym and its components: Describe (state the facts of the situation objectively), Express (share how you feel using "I" statements), Assert (ask clearly for what you want or state what you do not want), Reinforce (explain the positive consequences of the other person meeting your request), Mindful (stay focused on your goal and return to it if the conversation gets derailed), Appear confident (hold yourself with confidence even if you do not feel it), Negotiate (be willing to find a compromise if the full request cannot be met). The person works through each component in relation to a specific interpersonal situation, constructing their own DEAR MAN script. The script is then practised aloud and refined.',
  '["You need to ask for something important from another person and want to maximise your chances of being heard","You want to set a boundary or limit with someone but do not know how to do it without escalating","You have been avoiding a difficult conversation and want a structured approach to prepare for it","You tend to either over-apologise and under-ask, or become aggressive when you ask for what you need","You want to communicate feelings and needs in a relationship in a way that is both assertive and kind","You are preparing for a conversation that matters and want to think it through carefully first"]',
  '["A person who needs to ask their manager for a change in working conditions but fears being seen as difficult","Someone who wants to ask a partner to change a behaviour that is affecting the relationship","A person who needs to set a limit with a family member who regularly overrides their boundaries","Someone who has been too passive for too long and wants to practise speaking up assertively"]',
  '["Help me prepare a DEAR MAN for a conversation with my partner","I need to ask my boss for a pay rise — can we use DEAR MAN to prepare?","I want to set a boundary with my mother. Help me script it using DEAR MAN"]',
  '## DEAR MAN: Interpersonal Effectiveness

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

**A — Assert** *(Ask clearly for what you want or don''t want. No hinting. No hoping they''ll guess.)*

*"I would like you to ________" / "I''m asking for ________" / "I don''t want ________"*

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

*DEAR MAN does not guarantee the outcome — you cannot control the other person''s response. It gives you the best possible chance of being heard while staying grounded in who you are.*',
  'medium',
  'intervention',
  'Guides the construction and rehearsal of a DEAR MAN script for a specific interpersonal situation: Describe, Express, Assert, Reinforce, stay Mindful, Appear confident, Negotiate. Use when someone needs to ask for something, set a limit, or have a difficult conversation and wants to communicate clearly and assertively.',
  NULL
),
(
  'positive-data-log',
  'Positive Data Log',
  'CBT',
  'Gather evidence that the story you tell about yourself may not be the whole truth.',
  'The Positive Data Log (PDL) is a CBT technique developed to challenge negative core beliefs — the deeply held convictions about the self (such as "I am incompetent," "I am unlovable," or "I am a failure") that act as perceptual filters, letting in confirming evidence and screening out disconfirming evidence.

The PDL was developed within the cognitive therapy tradition by Judith Beck and others working with schema-level beliefs. Unlike surface-level automatic thought records, which work with specific situations, the PDL targets the underlying belief structures that generate these automatic thoughts in the first place.

The essential problem with negative core beliefs is not simply that they are negative, but that they are self-confirming: the person unconsciously attends to information that supports the belief, dismisses information that contradicts it ("that doesn''t count"), and interprets ambiguous information as further evidence for the belief. The PDL interrupts this selective attention bias by systematically directing attention toward evidence that does not fit the belief — and by examining the rationalizations used to dismiss that evidence.',
  'The specific negative core belief is identified and rated for strength (0–100%). The person keeps a daily log of events, interactions, and observations that in some way contradict or do not fit the belief. The facilitator helps the person notice and examine the dismissals that arise when they encounter such evidence ("that doesn''t count because..."). For each piece of evidence, the person examines whether the dismissal is fair, and what a more objective observer would make of the evidence. After an agreed period (typically one to two weeks), the cumulative evidence is reviewed and the belief rated again. The person is then helped to formulate a more balanced, nuanced belief that better accounts for all the evidence.',
  '["You hold a strongly negative belief about yourself that feels like an obvious truth rather than a belief","You notice that you dismiss positive information about yourself as irrelevant, accidental, or not really counting","You want to challenge a core belief — not by arguing with it, but by systematically gathering contradictory evidence","You have been in therapy for a while and want to work at the level of underlying beliefs rather than specific situations","You find that your automatic thoughts in many different situations seem to be driven by the same underlying theme","You want to develop a more balanced, evidence-based picture of yourself over time"]',
  '["A person who believes they are incompetent and notices they systematically dismiss any success as luck or the result of others'' efforts","Someone who believes they are unlovable and pays no attention to evidence that others care for them","A person whose belief that they are a failure affects every area of their life despite external evidence to the contrary","Someone who keeps being surprised when people respond positively to them because their core belief predicts rejection"]',
  '["Help me set up a positive data log to challenge my belief that I''m a failure","I want to gather evidence against my core belief that I''m not good enough","Can we work on my core belief that I''m fundamentally unlovable using a positive data log?"]',
  '## Positive Data Log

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
- Note any dismissal your mind produces ("that doesn''t count because...") — you will examine it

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
- *"That doesn''t count because..."*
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

*Core beliefs do not disappear quickly — they have been operating for a long time. The PDL works gradually, building a body of counter-evidence that eventually makes the old belief harder to maintain uncritically.*',
  'medium',
  'intervention',
  'Sets up a Positive Data Log to challenge a specific negative core belief: the person keeps a daily log of evidence that contradicts the belief, examines their dismissals of that evidence, and builds toward a more balanced self-concept over time. Use when someone holds a deeply negative belief about themselves that feels like obvious truth.',
  NULL
),
(
  'wise-mind',
  'Wise Mind',
  'DBT',
  'Access the part of you that knows what is true — beyond emotion alone and beyond logic alone.',
  'Wise Mind is a foundational concept in Dialectical Behaviour Therapy (DBT), developed by Marsha Linehan. It describes a state of integrated knowing that synthesises two modes of mind that, when operating alone, are insufficient: Emotion Mind (governed entirely by feelings, urges, and emotional reactions) and Reasonable Mind (governed entirely by facts, logic, and rationality).

Linehan''s concept drew on the Buddhist notion of "wise mind" or "big mind" — a quality of knowing that is neither reactive nor detached, but grounded in both experience and wisdom. In DBT, Wise Mind is understood not as a special capacity available only to some people, but as something everyone possesses — though it may be difficult to access, particularly under conditions of emotional dysregulation, high stress, or chronic invalidation.

The practice of accessing Wise Mind involves learning to recognise when one is in Emotion Mind or Reasonable Mind (both of which have characteristic feelings and thought patterns), and then deliberately moving toward a more integrated state — using grounding, slowing down, and asking specific questions that invite a deeper quality of knowing. Wise Mind often presents not as a clear verbal answer but as a felt sense — a quality of "knowing in the bones."',
  'The facilitator introduces the three states of mind — Emotion Mind, Reasonable Mind, and Wise Mind — and helps the person recognise where they currently are. They are guided through a brief grounding or centring practice to help them move toward a more regulated state. From this state, they are invited to identify what Emotion Mind says about the current situation (its feelings, urges, and interpretations), and what Reasonable Mind says (the facts, logic, and rational analysis). They are then invited to move deeper — to consult Wise Mind, which holds both but is not dominated by either. Specific Wise Mind questions are offered: what do you know, in your bones? What would you advise a close friend? What can you live with looking back? What feels right, not just comfortable?',
  '["You are caught between what you feel and what you think you should do, and cannot find your way through","You are in emotional distress and need to access a calmer, wiser perspective","You want to make an important decision and need to include both your feelings and your reason","You feel emotionally flooded and need help finding a place that is steadier than your current emotional state","You want to practise accessing Wise Mind as a regular skill before you need it in a crisis","You are being pulled in opposite directions by different parts of yourself and need an integrating perspective"]',
  '["A person who is furious at their partner and wants to act from that fury, but suspects Wise Mind would have them respond differently","Someone who is making a major decision and has a strong felt sense that the logical choice is wrong","A person who has been told by Reasonable Mind that a situation is fine, but feels in their body that something is not right","Someone in DBT skills training who wants to practise Wise Mind as a foundational skill"]',
  '["Help me access my Wise Mind about a decision I''m facing","I''m stuck between my feelings and my logic — help me find my Wise Mind","Guide me through the Wise Mind practice"]',
  '## Wise Mind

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

*Wise Mind is a skill that deepens with practice. The more you pause to consult it in small, daily decisions, the more reliably it becomes available when the stakes are high.*',
  'low',
  'intervention',
  'Guides access to Wise Mind — the DBT concept of integrated knowing that synthesises Emotion Mind and Reasonable Mind. The person explores what each mind says about a situation, then sinks into Wise Mind for a grounded, integrated response. Use when someone is caught between feeling and logic, or needs access to a steadier, wiser perspective.',
  NULL
),
(
  'strengths-identification',
  'Strengths Identification',
  'SFBT',
  'Discover what you already bring — the capacities that are already in you, waiting to be used.',
  'Strengths identification is a core practice in Solution-Focused Brief Therapy (SFBT) and has been further developed through positive psychology (particularly through the work of Martin Seligman and colleagues on character strengths, and through the VIA Classification of Strengths). In SFBT, the emphasis on strengths is not motivational or positive-thinking oriented — it is epistemological: the therapist genuinely believes that clients already possess the resources they need, and that the task is to make those resources visible and accessible.

SFBT''s founders — Steve de Shazer, Insoo Kim Berg, and colleagues — observed that problem-focused conversations tend to generate more problem talk, while conversations that explore exceptions, competencies, and strengths tend to generate new possibilities and movement. Strengths work is therefore a therapeutic move, not simply an encouragement.

Research in positive psychology has demonstrated that people are systematically better at identifying their weaknesses than their strengths, and that helping people identify and use their signature strengths in new ways produces measurable increases in wellbeing and reductions in depression. The goal of this practice is not to produce a generic list of virtues but to help the person see specifically what is real and present in them — capacities they have demonstrated, values they have lived, things others turn to them for — and to connect these to their current situation.',
  'The facilitator guides the person through a series of discovery questions drawn from different domains of their experience: difficulties they have survived and what they needed in order to survive them; roles and relationships and what they have given to others; domains of natural ease, interest, and flow; values they have lived under pressure; and things they are quietly proud of but rarely name. The person is helped to distil these into specific, named strengths — not generic labels but particular capacities in their own words. The strengths are then connected to the person''s current situation: which are already active, which have been underused, and what becomes possible when leading with strengths rather than deficits.',
  '["You are struggling with confidence or self-worth and want to find a more accurate picture of who you are","You are facing a new challenge and want to identify the internal resources you bring to it","You feel defined by your problems and want to reconnect with your capacities","You have been through a difficult period and want to take stock of what you discovered about yourself","You are at a transition point and want to understand what you bring to the next chapter","You want to work from a strengths-based perspective rather than a deficit-focused one"]',
  '["A person who has just been made redundant and whose confidence has collapsed","Someone entering a new phase of life — parenthood, retirement, a career change — who wants to identify the strengths they bring to it","A person who has been through a serious illness and wants to understand what that experience revealed about them","Someone whose self-image is almost entirely defined by what they cannot do, rather than what they can"]',
  '["Help me identify my strengths — I''ve lost sight of what I''m good at","I want to do a strengths identification exercise","Let''s look at what capacities I bring to this situation"]',
  '## Strengths Identification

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

Look at what you''ve written. Distil it into five to eight genuine strengths — specific to you, in your own words, not generic labels:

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

*Strengths do not eliminate difficulty. They change your relationship to it — and remind you of what you already bring to the table.*',
  'low',
  'exploration',
  'Guides a structured strengths identification exercise: mining for strengths from difficulties survived, roles and relationships, interests and flow, and values lived under pressure. Then connects the identified strengths to the person''s current situation. Based on SFBT and positive psychology approaches.',
  NULL
);

-- ─── Seed method_parameters ──────────────────────────────────────────────────

INSERT OR IGNORE INTO method_parameters (method_id, name, label, type, description, required, placeholder, sort_order) VALUES
('inner-child',            'woundTheme',      'Wound Theme',        'string', 'The specific wound or theme to focus on (e.g. shame, abandonment, not being seen)',        0, 'e.g. shame, abandonment, not being enough',          0),
('inner-child',            'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('two-chair',              'criticTheme',     'Critic Theme',       'string', 'What the inner critic focuses on (e.g. laziness, not being good enough, failure)',           0, 'e.g. not being good enough, laziness, failure',      0),
('two-chair',              'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('worry-postponement',     'worryStyle',      'Worry Style',        'string', 'How the person''s worry typically manifests (e.g. catastrophising, health anxiety)',         0, 'e.g. catastrophising, reassurance-seeking',          0),
('worry-postponement',     'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('cost-benefit-analysis',  'focusItem',       'Focus Item',         'string', 'The behaviour, decision, or belief to examine (e.g. staying in this job)',                   0, 'e.g. staying in this job, avoiding conflict',        0),
('cost-benefit-analysis',  'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('safe-place',             'purpose',         'Purpose',            'string', 'The reason for building this resource (e.g. preparation for trauma work, managing anxiety)', 0, 'e.g. grounding before deeper work, panic management',0),
('safe-place',             'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('self-compassion-break',  'difficulty',      'Difficulty',         'string', 'What the person is struggling with right now (e.g. self-criticism after a mistake)',         0, 'e.g. self-criticism after a mistake, grief',         0),
('self-compassion-break',  'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('life-review',            'lifePeriodFocus', 'Life Period Focus',  'string', 'The specific period or chapter of life to review (e.g. childhood, my twenties)',             0, 'e.g. childhood, my twenties, my first marriage',     0),
('life-review',            'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('dbt-dear-man',           'situation',       'Situation',          'string', 'The interpersonal situation to prepare for (e.g. asking for a pay rise)',                    0, 'e.g. asking for a pay rise, setting a limit with family', 0),
('dbt-dear-man',           'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('positive-data-log',      'coreBelief',      'Core Belief',        'string', 'The negative core belief to challenge (e.g. I am incompetent)',                              0, 'e.g. I am incompetent, I am unlovable, I am a failure', 0),
('positive-data-log',      'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('wise-mind',              'situation',       'Situation',          'string', 'The situation to apply Wise Mind to (e.g. deciding whether to leave a relationship)',        0, 'e.g. deciding whether to end a relationship',        0),
('wise-mind',              'sessionId',       'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1),
('strengths-identification','context',        'Context',            'string', 'The situation or challenge to connect strengths to (e.g. rebuilding after redundancy)',      0, 'e.g. rebuilding confidence after redundancy',        0),
('strengths-identification','sessionId',      'Session ID',         'string', 'Optional anonymous session ID for continuity tracking',                                      0, NULL,                                                 1);
