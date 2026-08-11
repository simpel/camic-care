import { prisma } from "../../src/index";

type ArticleSeed = {
  slug: string;
  category: "Guide" | "Insight" | "Report";
  title: string;
  hook: string;
  tagline: string;
  readMinutes: number;
  imagePrompt: string;
  evidenceSources: string[];
};

/**
 * Canonical /library/articles article content, seeded into the `Article` table the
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
    evidenceSources: [
      "Barlow, D. H., & Craske, M. G. (2006). Mastery of Your Anxiety and Panic (MAP). Oxford University Press.",
      "Linehan, M. M. (2014). DBT Skills Training Manual (TIPP & Grounding skills). Guilford Press.",
      "Meuret, A. E., et al. (2010). Respiratory feedback for treating panic disorder. Journal of Consulting and Clinical Psychology, 78(5), 635–645.",
    ],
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
    evidenceSources: [
      "Hayes, S. C., Strosahl, K. D., & Wilson, K. G. (2012). Acceptance and Commitment Therapy: The Process and Practice of Mindful Change. Guilford Press.",
      "Clark, D. A., & Beck, A. T. (2010). Cognitive Therapy of Anxiety Disorders: Science and Practice. Guilford Press.",
      "Eifert, G. H., & Forsyth, J. P. (2005). Acceptance and Commitment Therapy for Anxiety Disorders. New Harbinger Publications.",
    ],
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
    evidenceSources: [
      "Martell, C. R., Dimidjian, S., & Herman-Dunn, R. (2010). Behavioral Activation for Depression: A Clinician's Guide. Guilford Press.",
      "Dimidjian, S., et al. (2006). Randomized trial of Behavioral Activation, Cognitive Therapy, and Antidepressant Medication in Adults With Major Depression. Journal of Consulting and Clinical Psychology, 74(4), 658–670.",
    ],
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
    evidenceSources: [
      "Marlatt, G. A., & Donovan, D. M. (2005). Relapse Prevention: Maintenance Strategies in the Treatment of Addictive Behaviors. Guilford Press.",
      "Bowen, S., Chawla, N., & Marlatt, G. A. (2011). Mindfulness-Based Relapse Prevention for Addictive Behaviors. Guilford Press.",
    ],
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
    evidenceSources: [
      "Gilbert, P. (2010). Compassion Focused Therapy: Distinctive Features. Routledge.",
      "Neff, K. D. (2003). Self-Compassion: An Alternative Conceptualization of a Healthy Attitude Toward Oneself. Self and Identity, 2(2), 85–101.",
      "Germer, C. K., & Neff, K. D. (2013). Self-Compassion in Clinical Practice. Journal of Clinical Psychology, 69(8), 856–867.",
    ],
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
    evidenceSources: [
      "Lambert, M. J. (2010). Prevention of Treatment Failure: The Use of Measuring, Monitoring, and Feedback in Clinical Practice. American Psychological Association.",
      "Horvath, A. O., & Symonds, B. D. (1991). Relation between working alliance and outcome in psychotherapy: A meta-analysis. Journal of Counseling Psychology, 38(2), 139–149.",
    ],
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
    evidenceSources: [
      "Tarescavage, A. M., & Ben-Porath, Y. S. (2014). Providing psychological test feedback to clients: A quantitative review. Psychological Assessment, 26(4), 1058–1069.",
      "Lambert, M. J. (2007). President's address: What we have learned from a decade of research aimed at improving psychotherapy outcome in routine care. Psychotherapy Research, 17(1), 1–14.",
    ],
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
    evidenceSources: [
      "Kazdin, A. E. (2007). Mediators and mechanisms of change in psychotherapy research. Annual Review of Clinical Psychology, 3, 1–27.",
      "Cuijpers, P., et al. (2019). Specific components of cognitive behavior therapy for depression: A meta-analysis. Clinical Psychology Review, 69, 41–49.",
    ],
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
    evidenceSources: [
      "Stone, A. A., et al. (2006). A snapshot of the age distribution of psychological well-being in the United States. PNAS, 107(22), 9985–9990.",
      "Kahneman, D., et al. (2004). A survey method for characterizing daily life experience: The day reconstruction method. Science, 306(5702), 1776–1780.",
    ],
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
    evidenceSources: [
      "Locke, E. A., & Latham, G. P. (2002). Building a practically useful theory of goal setting and task motivation. American Psychologist, 57(9), 705–717.",
      "Gollwitzer, P. M. (1999). Implementation intentions: Strong effects of simple plans. American Psychologist, 54(7), 493–503.",
    ],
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
    evidenceSources: [
      "Shimokawa, K., Lambert, M. J., & Smart, D. W. (2010). Enhancing treatment outcome of patients at risk of treatment failure: Meta-analytic evaluation of feedback systems. Journal of Consulting and Clinical Psychology, 78(3), 298–311.",
    ],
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
        evidenceSources: article.evidenceSources,
        order,
        ...imagePrompts,
      },
      create: {
        id: `article-${article.slug}`,
        slug: article.slug,
        category: article.category,
        title: article.title,
        hook: article.hook,
        tagline: article.tagline,
        readMinutes: article.readMinutes,
        evidenceSources: article.evidenceSources,
        order,
        ...imagePrompts,
      },
    });
  }
}
