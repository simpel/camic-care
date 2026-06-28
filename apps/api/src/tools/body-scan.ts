import { registry } from "./registry.js";
import { recordInvocation } from "../db/client.js";

function buildGuide(duration: string): string {
  const isShort = duration === "short";
  const isLong = duration === "long";

  const intro = isShort
    ? "This is a 5–8 minute body scan."
    : isLong
      ? "This is a 30–40 minute body scan."
      : "This is a 15–20 minute body scan.";

  const footDetail = isShort
    ? `Bring your attention to your feet. Notice any sensations — tingling, warmth, pressure, or simply the feeling of contact with the floor or bed. You don't need to change anything. Just notice.`
    : `Bring your attention to the soles of your feet. Notice the temperature. The texture of whatever they're resting against. Any tingling, pulsing, numbness, or aliveness. Spend a moment with the toes — the spaces between them. The top of the foot. The heel. Whatever is here, let it be here without needing to change it.`;

  const legDetail = isShort
    ? `Now move your attention up through your calves, knees, and thighs. Noticing whatever is present — heaviness, lightness, tension, ease.`
    : `Slowly move your attention up through the ankles. The calves — the muscle, the bone, the skin. Notice any tightness or softness. Move to the shins. The knees. Spend time here — the knees carry a lot. Up through the thighs. The front, the back, the inner surface. Whatever you find, acknowledge it without judgment. It is simply what is here.`;

  const torsoDetail = isShort
    ? `Bring attention to your belly and chest. Notice the rise and fall of your breath. Then your back, and your shoulders — noticing where you might be holding.`
    : `Bring your attention to the pelvis and the base of the spine. Notice the weight of your body at this point of contact. Move up through the lower back — a common place to hold tension. The middle back. The upper back. Notice the shoulder blades resting against whatever supports you.

Now the belly. Feel the gentle movement of breath here — the rise on the inhale, the fall on the exhale. You are not controlling the breath; you are observing it.

Move to the chest. The ribcage expanding and contracting. The heart beating — you may or may not feel it. The front of the chest, the sternum.`;

  const armsDetail = isShort
    ? `Move down through your arms to your hands, noticing any tingling or warmth in the fingertips.`
    : `Bring attention to the shoulders — front, top, back. Notice any holding, bracing, or tension. If there is any, you don't need to release it — just acknowledge it.

Down through the upper arms. The elbows. The forearms. The wrists. And into the hands — the palms, the back of the hands, each finger in turn. The fingertips are often where we first notice sensation. Tingling, warmth, pulsing. Whatever is here.`;

  const neckFaceDetail = isShort
    ? `Finally, your neck, jaw, and face. Notice especially the jaw — many of us hold tension there without realising it. Let it soften, or simply notice if it doesn't.`
    : `Bring your attention up through the neck — the back, the sides, the throat. The throat is a vulnerable place. Notice what is there without needing to fix it.

Up into the face. The jaw — notice if it is clenched, slack, or somewhere between. You might let it soften slightly. The mouth. The tongue resting in the mouth. The cheeks. The eyes — even behind closed eyelids, there is often activity. Let that settle. The forehead — where we often hold the effort of thinking. Let the forehead be smooth. The scalp, the top of the head.`;

  const closing = isShort
    ? `Take a moment to feel your whole body at once. Then, gently, wiggle your fingers and toes and bring your attention back to the room.`
    : `Now expand your awareness to hold the whole body at once — from the soles of your feet to the top of your head. Not scanning piece by piece, but resting in the experience of the whole body breathing, being, here.

Stay with this for as long as feels right.

When you are ready to close, gently deepen your breath. Begin to move your fingers and toes slowly. Bring a small movement to your hands, your feet. When you are ready, open your eyes, letting them adjust to the light.

Take a moment before you move. Notice what you are carrying from this practice.`;

  return `# Body Scan

${intro}

---

## Before You Begin

Find a comfortable position — lying down is traditional, but sitting is fine. If lying down, have your arms slightly away from your body, palms facing up. Let your feet fall naturally apart.

Close your eyes, or soften your gaze downward.

Take three slow, natural breaths. With each exhale, let your body settle a little more into whatever is supporting it.

---

## The Practice

The body scan is not a relaxation exercise — though relaxation may happen. It is a practice of *attention*: systematically moving awareness through the body, noticing whatever is present in each region, without trying to change it.

If you notice tension, you are not failing. If your mind wanders, you are not failing. Each time you notice your attention has drifted and bring it back to the body, that *is* the practice. You are not doing the practice when your mind is still — you are doing it when you notice it has wandered and return.

---

## Feet and Lower Legs

${footDetail}

${legDetail}

---

## Torso

${torsoDetail}

---

## Arms and Hands

${armsDetail}

---

## Neck, Face, and Head

${neckFaceDetail}

---

## Closing

${closing}

---

*This session is based on the Body Scan practice developed by Jon Kabat-Zinn as part of Mindfulness-Based Stress Reduction (MBSR). It is a self-reflection tool and not a substitute for professional mental health support.*`;
}

registry.register(
  {
    id: "body-scan",
    name: "Body Scan",
    description:
      "Guides the user through a mindfulness body scan meditation. Use when a user wants to develop present-moment body awareness, reduce stress, prepare for deeper emotional work, or practise non-judgmental attention to physical sensation. Available in short (5–8 min), medium (15–20 min), and long (30–40 min) formats.",
    parameters: [
      {
        name: "duration",
        type: "string",
        description:
          "Preferred duration of the body scan: 'short' (5–8 min), 'medium' (15–20 min), or 'long' (30–40 min). Defaults to medium.",
        required: false,
      },
      {
        name: "sessionId",
        type: "string",
        description: "Optional anonymous session ID for progress tracking",
        required: false,
      },
    ],
    school: "Mindfulness",
    intensity: "low",
    sessionPhase: "opening",
  },
  async (request) => {
    const rawDuration = (request.args["duration"] as string | undefined) ?? "medium";
    const duration = ["short", "medium", "long"].includes(rawDuration) ? rawDuration : "medium";
    const sessionId = request.args["sessionId"] as string | undefined;

    if (sessionId && request.env) {
      await recordInvocation(request.env, sessionId, "body-scan", "Mindfulness");
    }

    return {
      toolId: "body-scan",
      success: true,
      data: { guide: buildGuide(duration) },
    };
  }
);
