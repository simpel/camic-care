import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(anxietyLevel: number): string {
  const intensity = anxietyLevel >= 7 ? "high" : anxietyLevel >= 4 ? "medium" : "low";

  const primaryTechnique =
    intensity === "high"
      ? `## Start Here: 5-4-3-2-1 Senses (for high activation)

Your nervous system is highly activated right now. We start with the most concrete technique — anchoring through the five senses.

**5 — Name 5 things you can SEE right now.**
Look around you slowly. Name them aloud or in writing. Be specific: not "a lamp" but "a silver lamp with a white shade to my left."

> 1. ___________________
> 2. ___________________
> 3. ___________________
> 4. ___________________
> 5. ___________________

**4 — Name 4 things you can physically FEEL (touch).**
The fabric under your hands. The temperature of the air. The weight of your feet on the floor. The pressure of your back against the chair.

> 1. ___________________
> 2. ___________________
> 3. ___________________
> 4. ___________________

**3 — Name 3 things you can HEAR right now.**
Not what you expect to hear — what is actually audible in this moment. Distant traffic? Your own breathing? A hum?

> 1. ___________________
> 2. ___________________
> 3. ___________________

**2 — Name 2 things you can SMELL.**
If nothing is obvious, move closer to something — your sleeve, a mug, the air near a window.

> 1. ___________________
> 2. ___________________

**1 — Name 1 thing you can TASTE.**
Whatever is present in your mouth right now.

> 1. ___________________

**Notice:** You are here. Your body is in a room. The anxiety is real, but you are also, right now, safe enough to do this exercise.`
      : intensity === "medium"
        ? `## Start Here: Breath Anchor + Orienting (for moderate activation)

**Breath Anchor:**
Place one hand on your belly. Take a slow breath in through your nose for a count of 4. Hold gently for a count of 2. Exhale through your mouth for a count of 6. The longer exhale activates the parasympathetic nervous system — your body's brake.

Repeat 4 times. Don't force the breath — guide it.

**Orienting:**
This comes from Somatic Experiencing — when animals survive a threat, they orient their senses to confirm they are safe. We can do this deliberately.

Slowly turn your head from side to side, as if you are gently looking around. Let your eyes move without forcing. You are scanning your environment — not for threats, but for safety. Notice: where is there light? Where is there space? What is the most open part of the room?

Let your body register: *I am here. This is now.*

**Physical anchor:**
Press your feet firmly into the floor. Feel the resistance of the ground pushing back. You are supported from below. Straighten your spine slightly. Notice the difference between the posture of collapse and the posture of presence.`
        : `## Start Here: Mindful Body Awareness (for low activation)

Take a moment to arrive fully in your body.

Begin with three natural breaths — not controlled, just observed. Notice the breath as it moves in through your nose, down into your lungs, and back out again.

Now bring your attention to your feet. What do you feel there? Temperature, pressure, texture. Move slowly up through your body, pausing wherever you notice something — tension, ease, warmth, aliveness.

You are not looking to change anything. You are simply making contact with your physical self, here, now.

When you feel settled, ask: *What does my body need right now?* Not your thoughts — your body. Rest, movement, warmth, water, contact?`;

  return `# Grounding Techniques

**Your current anxiety level:** ${anxietyLevel}/10

---

## Why Grounding Works

When anxiety rises, the body's threat response system activates — heart rate increases, breathing becomes shallow, the mind narrows onto the perceived danger. Grounding interrupts this by redirecting attention to concrete sensory and physical experience in the present moment.

The nervous system cannot sustain threat-level activation while it is genuinely engaged with immediate sensory data. Grounding shifts the system from "threat scanning" to "here and now."

---

${primaryTechnique}

---

## Additional Techniques to Build Your Toolkit

**Cold water:** Run cold water over your wrists or splash it on your face. The temperature shift activates the dive reflex, which slows heart rate and shifts nervous system state rapidly.

**Physical pressure:** Cross your arms over your chest and give yourself a firm squeeze, or press your palms together hard for 10 seconds and then release. Physical pressure is regulating.

**Movement:** Shake your hands out vigorously. Stamp your feet a few times. Roll your shoulders. The body processes stress through movement — even small movements help discharge activation.

**Safe place visualisation:** Close your eyes and picture a place — real or imagined — where you feel completely safe and at ease. Build it in detail: the light, the temperature, what you can see and hear. Spend 2–3 minutes there.

**Counting backwards:** From 100, by 3s (100, 97, 94…). This engages the prefrontal cortex — the part of the brain that anxiety tends to go offline — and interrupts the anxiety spiral.

---

## After the Grounding

Once you feel more settled — even partially — notice:

- What is the anxiety level now? (0–10)
- What triggered the activation, if you know?
- What does your body need in the next hour to stay regulated?

Grounding is a stabilisation tool, not a resolution. If you find yourself frequently reaching high activation, working with a somatic-informed therapist can help you understand and change the underlying patterns.

---

*This session draws on techniques from Somatic Experiencing (Peter Levine), Polyvagal Theory (Stephen Porges), and trauma-informed stabilisation practice. It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "grounding-techniques",
    name: "Grounding Techniques",
    description:
      "Guides the user through somatic grounding techniques to reduce anxiety and re-establish present-moment safety. Use when a user is feeling anxious, dissociated, overwhelmed, or activated. The technique selected is adapted to the user's current anxiety level: high activation uses 5-4-3-2-1 sensory grounding; moderate uses breath anchor and orienting; low uses mindful body awareness.",
    parameters: [
      {
        name: "anxietyLevel",
        type: "number",
        description:
          "Current anxiety or activation level on a scale of 0–10, where 0 is completely calm and 10 is peak distress",
        required: true,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Somatic",
    intensity: "low",
    sessionPhase: "opening",
  },
  async (request) => {
    const anxietyLevel = Math.min(10, Math.max(0, Number(request.args["anxietyLevel"] ?? 5)));
    const sessionId = request.args["sessionId"] as string | undefined;

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "grounding-techniques", "Somatic");
    }

    return {
      toolId: "grounding-techniques",
      success: true,
      data: { guide: buildGuide(anxietyLevel) },
    };
  }
);
