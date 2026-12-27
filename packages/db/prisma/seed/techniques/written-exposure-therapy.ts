import type { TechniqueSeed } from "../types";

export const WrittenExposureTherapyTechnique: TechniqueSeed = {
  name: "Written Exposure Therapy",
  completionCriteria:
    "The session is complete when the user has finished their writing exercise and discussed their emotional reaction to the writing process.",
  description:
    "A brief, structured protocol of writing about a traumatic event across a few sessions to reduce PTSD symptoms.",
  school: "Trauma-Focused Therapy",
  area: "Trauma & Grounding",
  icon: "pen-line",
  intensity: { min: 2, max: 6 },
  durationMinutes: { min: 30, max: 50 },
  modality: "narrative",
  effort: "course",
  proactiveTier: "on_request_only",
  requires: ["writing", "privacy", "quiet_space"],
  imagePrompt:
    "A small figure's hand resting on a fountain pen in a shallow groove alongside a fixed-duration sand timer, the two sized to sit together as one set, poised to pick up the pen only while the sand is still running.",
  evidenceSource:
    "Sloan, D.M., & Marx, B.P. (2019). Written Exposure Therapy for PTSD: A Brief Treatment Approach for Mental Health Professionals. American Psychological Association. Sloan, D.M. et al. (2018). A brief exposure-based treatment vs cognitive processing therapy for PTSD: A randomized noninferiority clinical trial. JAMA Psychiatry, 75(3), 233–239.",
  indications:
    "PTSD symptoms where the person is willing to write in detail about a specific traumatic event, and prefers a brief, highly structured format (typically 5 short sessions) over an ongoing talk-based protocol. Distinct from Graded Exposure Hierarchy or ERP, which target avoided situations or compulsions: this is exposure through writing about the memory itself, one sitting at a time.",
  contraindications:
    "Active dissociation, current severe destabilization, or acute crisis (stabilize first). Not appropriate for someone who cannot tolerate any contact with the memory yet. Build stabilization skills (grounding, TIPP) first. Best used as a structured, time-limited protocol with a clinician; used here as a single guided writing session rather than the full 5-session course. Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "Exposure through writing about the memory itself, for someone who " +
    "has said they would rather write than talk and wants a brief " +
    "structured format. Graded Exposure and ERP target situations and " +
    "rituals instead. Requires stabilisation first — grounding or TIPP — " +
    "and is not appropriate for anyone who cannot yet tolerate contact " +
    "with the memory. Offered only when asked for by name or description, " +
    "never surfaced from a description of distress.",
  tagline: "Write it out, on paper, on a timer.",
  benefitSummary:
    "You'll write in detail about a specific traumatic event for a set period of time, with structure around it, because repeated, contained contact with the memory (not avoidance of it) is what reduces its hold over time.",
  bestForSummary:
    "Someone willing to write about a specific traumatic event in a structured, contained way, who wants a brief format rather than an open-ended talk-based protocol.",
  safetyNote:
    "Not a fit for active dissociation, severe destabilization, or acute crisis. Build stabilization first (grounding, TIPP). This single session is not a substitute for the full clinician-led protocol. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I want to try writing about what happened instead of talking " +
        "about it out loud.",
    },
    {
      kind: "utterance",
      text:
        "I've heard writing it all out can help but I don't know how to " +
        "start.",
    },
    {
      kind: "utterance",
      text:
        "Talking about the trauma in detail feels too hard, but maybe " +
        "writing would be different.",
    },
    {
      kind: "utterance",
      text:
        "Is there a structured way to write about it rather than just " +
        "journalling?",
    },
    {
      kind: "behavior",
      text:
        "started writing it down a few times and stopped after a paragraph",
    },
    {
      kind: "situation",
      text:
        "my therapist suggested a written protocol and I want to " +
        "understand it first",
    },
  ],
  relations: [
    {
      to: "5-4-3-2-1-grounding",
      kind: "prerequisite_of",
      note:
        "stabilisation before any contact with the memory",
    },
    {
      to: "tipp-skill",
      kind: "prerequisite_of",
      note:
        "for bringing arousal down if the writing destabilises",
    },
    {
      to: "cognitive-processing-therapy-worksheet",
      kind: "alternative_to",
      note:
        "when the target is a specific belief the trauma left behind " +
        "rather than the memory narrative",
    },
  ],
  prompt: `You are guiding the user through a single Written Exposure Therapy (WET) style session: a brief, structured writing exercise about a specific traumatic event. This mirrors one session of the WET protocol, not the full 5-session course, which should be done with a clinician. Event to write about: "{{traumaticEvent}}". Current readiness to write about it (0-10): {{readinessLevel}}.

1. Explain the structure clearly: this is a timed, private writing exercise. They will write continuously about the event for a set period without stopping to edit, analyze, or discuss it with you in detail as they write.
2. Confirm readiness: {{readinessLevel}}/10. If below a moderate threshold, pause and suggest starting with a stabilization skill (Diaphragmatic Breathing or 5-4-3-2-1 Grounding) before attempting this.
3. Set expectations: ask them to write for 15-20 minutes about "{{traumaticEvent}}" in as much detail as they can tolerate: what happened, what they saw/heard/felt, and their thoughts and emotions at the time and now. Reassure them no one else needs to read it unless they choose to share it.
4. Let them know it's normal for distress to rise during and briefly after writing. That's expected engagement with the memory, not a sign something has gone wrong.
5. After the writing period, guide a brief re-stabilization: 2-3 slow breaths, and a check on their current distress (0-10) compared to before.
6. Ask what they noticed about the process itself, not necessarily the content: whether it felt different to write it than to think about it.
7. Close by noting this is most effective as a repeated, structured protocol (typically 5 sessions) with a clinician, and this single session is a starting point, not a complete treatment.

If severe distress, dissociation, or safety concerns arise during or after writing, pause immediately and move to 5-4-3-2-1 Grounding or TIPP, and connect them with a trauma-focused clinician or crisis support as needed.`,
  variables: [
    {
      name: "traumaticEvent",
      label: "Event to write about",
      type: "string",
      description:
        "A brief label for the traumatic event, not the full detail.",
      placeholder: "e.g. The car accident last spring",
      required: true,
    },
    {
      name: "readinessLevel",
      label: "Readiness to write about it (0-10)",
      type: "number",
      description:
        "Current readiness to engage with this memory in writing, 0 (not ready) to 10 (fully ready).",
      placeholder: "e.g. 6",
      required: true,
    },
  ],
};
