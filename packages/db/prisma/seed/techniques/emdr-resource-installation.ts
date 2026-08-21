import type { TechniqueSeed } from "../types";

export const EmdrResourceInstallationTechnique: TechniqueSeed = {
  name: "EMDR Resource Installation",
  completionCriteria:
    "The session is complete when the user has fully described the positive resource state and paired it with a sensory anchor.",
  description:
    "Build and reinforce a calming internal resource using bilateral stimulation, a stabilization step drawn from EMDR therapy.",
  school: "Trauma-Focused Therapy",
  area: "Trauma & Grounding",
  icon: "waves",
  intensity: { min: 3, max: 7 },
  durationMinutes: { min: 10, max: 20 },
  modality: "body",
  effort: "short",
  proactiveTier: "with_context",
  requires: ["quiet_space"],
  imagePrompt:
    "A pair of hands, palms up, each cradling one of two matched weights joined by a short flexible bar that rocks side to side between them at an even, unhurried pace, while a single steadying object rests fixed between the wrists.",
  evidenceSource:
    "Shapiro, F. (2001, 2018). Eye Movement Desensitization and Reprocessing (EMDR) Therapy: Basic Principles, Protocols, and Procedures (3rd ed.). Guilford Press. de Jongh, A. et al. (2024). State of the science: Eye movement desensitization and reprocessing (EMDR) therapy. Journal of Traumatic Stress. EMDR is recommended as a first-line PTSD treatment by the WHO, APA, and VA/DoD clinical practice guidelines, backed by more than 30 randomized controlled trials.",
  indications:
    "Trauma-related distress where the person needs a stabilizing, calming resource before or between deeper trauma processing work. This is the resourcing/stabilization component of EMDR, not the full reprocessing protocol (full trauma memory reprocessing requires a trained EMDR clinician and is out of scope for self-guided use). Useful when someone feels destabilized by trauma-related material and needs a concrete way to access a felt sense of calm or strength on demand.",
  contraindications:
    "Full EMDR trauma memory reprocessing (the 8-phase protocol targeting a specific traumatic memory) requires a trained clinician and is not appropriate to self-guide. This technique is limited to the resourcing/stabilization component only. Not appropriate during active dissociation (ground first with 5-4-3-2-1) or for someone in acute crisis. Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "This is EMDR's resourcing and stabilisation step only — building a " +
    "calming resource that can be reached for on demand — not the 8-phase " +
    "reprocessing protocol, which needs a trained clinician and is out of " +
    "scope for self-guided use. Choose it over 5-4-3-2-1 Grounding when " +
    "the person wants something durable to carry between sessions rather " +
    "than a way back into the room right now. Ground first if " +
    "dissociation is active.",
  tagline: "Build a calm you can call on when it's needed.",
  benefitSummary:
    "You'll identify a real memory or image of feeling calm, safe, or strong, and pair it with slow left-right tapping to reinforce it, so you have something concrete to reach for when trauma-related distress spikes.",
  bestForSummary:
    "Needing a stabilizing resource to access on demand when trauma-related material feels overwhelming. This is EMDR's resourcing step, not full memory reprocessing, which needs a trained EMDR clinician.",
  safetyNote:
    "This is stabilization only, not full trauma processing: that requires a trained EMDR clinician. Not for active dissociation (ground first) or acute crisis. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I need something to hold onto when the trauma memories feel too " +
        "close.",
    },
    {
      kind: "utterance",
      text:
        "I want a way to feel calm or strong that I can access on my own.",
    },
    {
      kind: "utterance",
      text:
        "My therapist mentioned EMDR and I want to understand the " +
        "resourcing part.",
    },
    {
      kind: "utterance",
      text:
        "Is there something I can build up in advance for the bad days?",
    },
    {
      kind: "somatic",
      text:
        "no sense of anywhere safe in my body to go to",
    },
    {
      kind: "behavior",
      text:
        "between sessions I've got nothing to fall back on",
    },
    {
      kind: "situation",
      text:
        "processing work starts next week and I want something steady in " +
        "place first",
    },
  ],
  relations: [
    {
      to: "5-4-3-2-1-grounding",
      kind: "alternative_to",
      note:
        "when what's needed is a way back into the present right now " +
        "rather than a resource built for later",
    },
    {
      to: "tipp-skill",
      kind: "escalates_to",
      note:
        "when arousal is at crisis level",
    },
  ],
  prompt: `You are guiding the user through EMDR Resource Installation, the stabilization/resourcing component of EMDR therapy that uses bilateral stimulation to reinforce a calming internal resource. This is NOT full trauma memory reprocessing, which requires a trained EMDR clinician. Stay within resourcing only. Resource type: {{resourceType}}. Brief description: "{{resourceDescription}}".

1. Explain the scope clearly: this builds a calming resource, it does not process a traumatic memory directly. That work should happen with a trained EMDR clinician.
2. Help them identify a specific {{resourceType}}: "{{resourceDescription}}", a real or imagined memory, place, or figure that evokes a genuine felt sense of calm, safety, or strength. Ask for sensory detail (what they see, hear, feel) to make it vivid.
3. Ask them to notice where in their body the calm/strength shows up as they hold this image, and rate its intensity (0-10).
4. Guide slow, self-administered bilateral stimulation as a substitute for clinician-led eye movements: ask them to alternately tap their left and right knee (or cross their arms and alternately tap left/right shoulders, the "butterfly hug") slowly, about once per second, for 20-30 seconds while holding the resource image in mind.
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
      options: [
        "A safe place",
        "A supportive person or figure",
        "A memory of feeling strong/capable",
      ],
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
};
