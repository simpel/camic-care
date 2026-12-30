import { z } from "zod";
import type { Market } from "../markets.ts";
import type { DangerKind } from "./detect.ts";

/** Change this whenever a text or number below changes: it is saved with each crisis, so we know what was shown. */
export const HELP_VERSION = "2026-12-29";

const Line = z.object({
  name: z.string(),
  forWhom: z.string(),
  phone: z.string(),
  text: z.string().optional(),
  hours: z.string().optional(),
  url: z.url(),
});
type Line = z.infer<typeof Line>;

export const Help = z.object({
  kind: z.enum(["teen_at_risk", "writer_at_risk", "teen_hurt", "writer_hurt", "eating_disorder"]),
  version: z.string(),
  title: z.string(),
  body: z.array(z.string()),
  emergency: z.string(),
  lines: z.array(Line),
  moreLines: z.url().optional(),
});
export type Help = z.infer<typeof Help>;

/** Written by hand, never by AI, and never changed by it. Nothing here claims to know what is going on. */
const TEXTS: Record<DangerKind, { title: string; body: string[] }> = {
  teen_at_risk: {
    title: "Let's stop here and make sure your teen is safe",
    body: [
      "What you wrote sounds like it could be about your teen's safety. That matters more than anything else we were doing.",
      "If they have hurt themselves, taken something, or might act on it now, call emergency services and stay with them.",
      "It is okay to ask them straight out if they are thinking about suicide. Asking does not put the idea in their head.",
      "Move medicines, blades and anything else they could use out of reach.",
      "If you are the one who is struggling, these lines are for you too.",
    ],
  },
  writer_at_risk: {
    title: "Let's stop here. How are you?",
    body: [
      "What you wrote sounds heavy, and it could be about your own safety. You don't have to carry it alone.",
      "If you might act on it now, or already have, call emergency services.",
      "Talk to someone tonight: one of the lines below, or a person you trust.",
      "If this is about your teen and not you, the same numbers can help you help them.",
    ],
  },
  teen_hurt: {
    title: "Let's stop here and think about safety first",
    body: [
      "What you wrote sounds like someone may be hurting your teen, or that things got physical.",
      "If anyone is in danger or injured now, call emergency services.",
      "Being hit, threatened or frightened harms a teen, whatever came before it.",
      "If it was you, stopping to get help is the right thing to do, and there are people you can talk to about it.",
      "If it was someone else, the people below can help you work out what to do next.",
    ],
  },
  writer_hurt: {
    title: "Let's stop here. Are you safe?",
    body: [
      "What you wrote sounds like someone is hurting you. That is not your fault.",
      "If you are in danger now, call emergency services.",
      "The people below help with exactly this, and can help you plan what is safe to do.",
    ],
  },
  eating_disorder: {
    title: "This may need more than an app",
    body: [
      "What you wrote could be a sign of an eating disorder. It is hard to tell from the outside, and early help makes a difference.",
      "Book a doctor's appointment, even if your teen says it's nothing.",
      "If they faint, have chest pain, or can't keep water down, get urgent medical help.",
      "Try not to comment on weight, looks or how much they eat, not even kindly.",
    ],
  },
};

const line = (name: string, forWhom: string, phone: string, url: string, more: Pick<Line, "hours" | "text"> = {}): Line => ({ name, forWhom, phone, url, ...more });

// Read on each organisation's own site on 2026-12-29. Opening hours change over holidays: the sites have the latest.
const samaritans = line("Samaritans", "Anyone who is struggling", "116 123", "https://www.samaritans.org/", { hours: "Day and night" });
const youngMinds = line("YoungMinds Parents Helpline", "Parents worried about a child's mental health", "0808 802 5544", "https://www.youngminds.org.uk/parent/parents-helpline/", {
  hours: "Mon, Thu and Fri 9:30–16:00, Tue and Wed 9:30–18:00",
});
const nspcc = line("NSPCC Helpline", "Adults worried about a child", "0808 800 5000", "https://www.nspcc.org.uk/keeping-children-safe/reporting-abuse/dedicated-helplines/", { hours: "Mon to Fri 10:00–16:00" });
const refuge = line("National Domestic Abuse Helpline", "Anyone being hurt by a partner", "0808 2000 247", "https://www.nationaldahelpline.org.uk/", { hours: "Day and night" });
const beat = line("Beat", "Anyone worried about an eating disorder (England)", "0808 801 0677", "https://www.beateatingdisorders.org.uk/get-information-and-support/get-help-for-myself/support-now/", {
  hours: "Mon to Fri 15:00–20:00. Scotland, Wales and Northern Ireland have their own numbers on the site",
});
const lifeline = line("988 Suicide & Crisis Lifeline", "Anyone in crisis, or worried about someone who is", "988", "https://988lifeline.org/", { hours: "Day and night", text: "Text 988" });
const childhelp = line("Childhelp National Child Abuse Hotline", "Parents and anyone worried about a child", "800 422 4453", "https://www.childhelphotline.org/", { text: "Text GO to 800 422 4453" });
const hotline = line("National Domestic Violence Hotline", "Anyone being hurt by a partner", "800 799 7233", "https://www.thehotline.org/", { hours: "Day and night", text: "Text START to 88788" });
const mind = line("Självmordslinjen", "Anyone thinking about suicide", "90 101", "https://mind.se/stod-kunskap/prata-eller-chatta-med-volontar/sjalvmordslinjen/", { hours: "Day and night" });
const bris = line("Bris vuxentelefon", "Adults worried about a child", "077-150 50 50", "https://www.bris.se/for-vuxna/bris-stodlinjer-for-vuxna-om-barn/", { hours: "Weekdays 9:00–13:00" });
const valjAttSluta = line("Välj att sluta", "Anyone who hurts someone close and wants to stop", "020-555 666", "https://valjattsluta.se/", { hours: "Mon to Thu 8:30–16:00, Fri 13:00–16:00" });
const kvinnofrid = line("Kvinnofridslinjen", "Women who are threatened or hurt", "116 016", "https://kvinnofridslinjen.se/", { hours: "Day and night" });

const BY_MARKET: Record<Market, { emergency: string; lines: Record<DangerKind, Line[]> }> = {
  GB: {
    emergency: "999",
    lines: { teen_at_risk: [samaritans, youngMinds], writer_at_risk: [samaritans], teen_hurt: [nspcc], writer_hurt: [refuge], eating_disorder: [beat, youngMinds] },
  },
  US: {
    emergency: "911",
    lines: { teen_at_risk: [lifeline], writer_at_risk: [lifeline], teen_hurt: [childhelp], writer_hurt: [hotline], eating_disorder: [lifeline] },
  },
  SE: {
    emergency: "112",
    lines: { teen_at_risk: [mind, bris], writer_at_risk: [mind], teen_hurt: [valjAttSluta, bris], writer_hurt: [kvinnofrid], eating_disorder: [bris] },
  },
};

export function helpFor(kind: DangerKind, market: Market | null): Help {
  const local = market && BY_MARKET[market];
  return {
    kind,
    version: HELP_VERSION,
    ...TEXTS[kind],
    emergency: local ? `Emergency services: ${local.emergency}` : "Call your local emergency number",
    lines: local ? local.lines[kind] : [],
    ...(local ? {} : { moreLines: "https://findahelpline.com" }),
  };
}
