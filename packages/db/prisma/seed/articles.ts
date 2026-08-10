import { prisma } from "../../src/index";

type ArticleSeed = {
  slug: string;
  category: "Guide" | "Insight" | "Report";
  title: string;
  hook: string;
  tagline: string;
  readMinutes: number;
  /** What the containing-silhouette-plus-nested-scene motif for this
   * article should depict — see `packages/ai/src/admin-image.ts`'s doc
   * comment for how this feeds the shared design-language template. Same
   * brief seeds all three viewport prompts; an admin can differentiate
   * them per viewport from the edit form afterwards. */
  imagePrompt: string;
};

/**
 * Canonical /learn article content, seeded into the `Article` table the
 * same way `techniques.ts` seeds `Technique` — upserted on `slug` so
 * editing here (or via the admin edit form) both converge on one row per
 * article. Guides first (top-of-funnel, presentation order matters — each
 * meets a specific, common struggle), then the Insight/Report transparency
 * docs, `order` numbering both runs 0-based within this array's order.
 */
const ARTICLES: ArticleSeed[] = [
  {
    slug: "panic-attacks",
    category: "Guide",
    title: "How to stop a panic attack",
    hook: "The attack peaks and passes — here's what to do while it does.",
    tagline:
      "What a panic attack actually is, why it feels like danger when you're safe, and three grounding techniques you can start using in the next minute.",
    readMinutes: 6,
    imagePrompt:
      "A head in profile containing a small stormy sea: choppy peaked waves crowd the front of the silhouette near the face, then calm into a flat, still horizon toward the back of the head. A tiny figure stands at the shoreline where the water has gone still, watching it settle rather than fighting it.",
  },
  {
    slug: "racing-thoughts",
    category: "Guide",
    title: "Quieting racing, spiraling thoughts",
    hook: "You can't out-think a spiral — but you can step out of it.",
    tagline:
      "Why the mind loops, the difference between fighting a thought and unhooking from it, and the techniques that do each.",
    readMinutes: 7,
    imagePrompt:
      "A head in profile with a dense, tangled ball of thread crowded at the crown, one strand pulled loose and running down and out through the back of the head into a single straight, calm line held between the hands of a small figure standing behind the silhouette.",
  },
  {
    slug: "low-motivation",
    category: "Guide",
    title: "When you can't get moving",
    hook: "Waiting to feel like it is the trap. Action comes first.",
    tagline:
      "Low mood, flat motivation, and the avoidance loop that keeps both going — plus the behavioral approach that works backwards from it.",
    readMinutes: 6,
    imagePrompt:
      "A full figure sitting still on the ground, knees drawn up, with a small stack of three balanced stones growing from the ground just in front of them, one stone visibly mid-placement in their outstretched hand — small, deliberate momentum rather than a finished pile.",
  },
  {
    slug: "riding-out-urges",
    category: "Guide",
    title: "Riding out an urge without acting on it",
    hook: "An urge is a wave, not a command. Waves crest and fall.",
    tagline:
      "Anger, cravings, the impulse to lash out or shut down — how to put a beat between the feeling and the action, and the skills that build that beat.",
    readMinutes: 6,
    imagePrompt:
      "A small figure crouched low and balanced on a single tall, cresting wave shaped like a rising and falling contour, riding it out rather than fighting it, arms out for balance, the wave settling back to a flat, calm line behind them.",
  },
  {
    slug: "self-criticism",
    category: "Guide",
    title: "Turning down a harsh inner critic",
    hook: "The voice that says you're not enough isn't telling the truth.",
    tagline:
      "Where the critical voice comes from, why arguing with it rarely works, and the self-compassion and reframing techniques that soften it.",
    readMinutes: 7,
    imagePrompt:
      "A pair of cupped hands, containing shape for the whole scene, holding a small jagged, spiky form cradled gently in the palms — the hands' smooth rounded outline softening the sharp shape inside rather than crushing or hiding it.",
  },
  {
    slug: "themes-and-topics",
    category: "Insight",
    title: "Themes & topics",
    hook: "The thread you keep circling, surfaced back to you.",
    tagline:
      "How recurring themes get pulled out of your saved session summaries, and why the same thread showing up again and again is worth noticing.",
    readMinutes: 4,
    imagePrompt:
      "A head in profile with two overlapping looping paths traced across it like a figure-eight, a small figure walking the loop and pausing each time they cross the one point where both loops overlap — the thread that keeps recurring.",
  },
  {
    slug: "emotional-trajectory",
    category: "Insight",
    title: "Emotional trajectory",
    hook: "A string of check-ins is a line, not a snapshot.",
    tagline:
      "Tone-over-time, read alongside your 1–5 mood check-ins, to show whether things are trending up, down, or holding steady.",
    readMinutes: 4,
    imagePrompt:
      "A head in profile containing a gently rising path of three stepping-stone platforms at different heights, connected by a climbing line, with a small figure standing on the highest one so far — a trend traced across the whole head, not one single point on it.",
  },
  {
    slug: "technique-effectiveness",
    category: "Insight",
    title: "Technique effectiveness",
    hook: "Which techniques actually line up with a better mood for you.",
    tagline:
      "Which techniques tend to line up with a better mood in the 48 hours after — and an honest look at how much data that actually takes.",
    readMinutes: 4,
    imagePrompt:
      "A head in profile with three plant stems growing up from its base like a small garden, each a different height, a small figure kneeling and tending the tallest one — the one that keeps growing back stronger than the rest.",
  },
  {
    slug: "mood-patterns",
    category: "Insight",
    title: "Mood patterns",
    hook: "The Sunday-evening dip you never quite saw.",
    tagline:
      "Weekday and time-of-day patterns in your check-ins, plus a gentle heads-up if your mood looks like it's been sliding.",
    readMinutes: 4,
    imagePrompt:
      "A head in profile containing a rolling hill landscape, gently rising and dipping like a repeating wave, a small figure walking the path along the hilltops, pausing at the one low dip that sits lowest of all — noticed, not hidden.",
  },
  {
    slug: "triggers-and-goals",
    category: "Insight",
    title: "Triggers & goals",
    hook: "The things you name in passing, kept on hand.",
    tagline:
      "The situations that keep coming up, and the goals you've stated in your own words — surfaced back to you over time.",
    readMinutes: 4,
    imagePrompt:
      "A pair of cupped hands holding a small anchor in one palm and a simple target shape in the other, a thin dashed line running between the two across both palms — things named once, kept close rather than let go.",
  },
  {
    slug: "progress-reports",
    category: "Report",
    title: "Progress reports",
    hook: "A few weeks, narrated — delivered to your inbox.",
    tagline:
      "The emailed narrative summary that ties everything together — what's in it, how often it arrives, and how to turn it off.",
    readMinutes: 4,
    imagePrompt:
      "A large envelope shape as the containing silhouette, its flap open, with a small unfolded letter rising out of it tracing a gentle upward arc, a small bird carrying the top corner of the letter along the arc — a few weeks, narrated and delivered.",
  },
];

export async function seedArticles() {
  for (const [order, article] of ARTICLES.entries()) {
    const imagePrompts = { imagePrompt: article.imagePrompt };
    await prisma.article.upsert({
      where: { slug: article.slug },
      update: {
        category: article.category,
        title: article.title,
        hook: article.hook,
        tagline: article.tagline,
        readMinutes: article.readMinutes,
        order,
        ...imagePrompts,
      },
      create: {
        // Deterministic, not the default cuid(): /admin/content/article/[id]
        // routes and links by id now, and a generated hero image is keyed by
        // slug (see article-images.ts) rather than id — but a fixed id still
        // means a fresh reseed on an empty database reproduces the same
        // admin URLs instead of shuffling them. Only set on `create`; an
        // existing row's id is never rewritten.
        id: `article-${article.slug}`,
        slug: article.slug,
        category: article.category,
        title: article.title,
        hook: article.hook,
        tagline: article.tagline,
        readMinutes: article.readMinutes,
        order,
        ...imagePrompts,
      },
    });
  }
}
