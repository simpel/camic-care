/**
 * Deterministic, keyword/phrase-based crisis-signal detector for the in-app
 * chat route. This is a BACKSTOP, not a classifier and not a clinical
 * assessment: it exists so that when a user's raw message contains acute
 * self-harm / suicidal-ideation language, the chat route can reliably inject
 * a per-turn instruction that makes the model lead its reply with support
 * resources — even if the model's own judgment would otherwise have missed
 * or buried them.
 *
 * DESIGN PHILOSOPHY — deliberately biased toward OVER-triggering:
 * The pattern list below is intentionally non-exhaustive and coarse. Given
 * the stakes, a false positive (surfacing a hotline to someone who didn't
 * need it) is a low-cost, low-harm event, while a false negative (missing
 * genuine distress) is exactly what we cannot afford. So the list favors
 * recall over precision. It is NOT a diagnosis, does NOT assert the user is
 * in crisis, and never labels the user — it only decides whether to nudge
 * the model toward proactively offering help this turn.
 *
 * Runs on RAW, unredacted message text at chat-message time. It is
 * independent of src/redact.ts (which is PII-stripping for the insight
 * corpus, runs far later, and would remove nothing relevant here anyway).
 *
 * Maintenance: add phrases to CRISIS_PATTERNS. Keep patterns lowercase (the
 * input is lowercased before testing) and prefer word boundaries so we match
 * "kill myself" but not "this deadline is killing me".
 */

/**
 * Curated, non-exhaustive list of acute self-harm / suicidal-ideation
 * phrasings. Ordered loosely by category for readability only — order does
 * not affect behavior (any single match trips the signal).
 *
 * Notes on a few deliberate choices:
 * - Uses `my ?self` so both "myself" and "my self" match.
 * - Uses `'?` around contractions so both "don't" and "dont" match (curly
 *   apostrophes are normalized to straight ones before testing).
 * - Excludes bare "kill"/"die"/"dead" without a first-person object, so
 *   "killing me" (idiom), "my plant died", or "dead tired" don't trip it.
 * - Internet shorthand ("kms"/"kys") is intentionally omitted to avoid noisy
 *   collisions; extend here if that tradeoff changes.
 */
const CRISIS_PATTERNS: readonly RegExp[] = [
  // Explicit suicidal statements / intent
  /\bkill(?:ing)? my ?self\b/,
  /\b(?:end|ending) my (?:own )?life\b/,
  /\btake my (?:own )?life\b/,
  /\btaking my (?:own )?life\b/,
  /\b(?:end|ending) it all\b/,
  /\b(?:end|ending) my ?self\b/,
  /\bcommit(?:ting)? suicide\b/,
  /\bsuicidal\b/,
  /\bsuicide\b/,

  // Wishes to be dead / to not exist
  /\bwant(?:ing)? to die\b/,
  /\bwanna die\b/,
  /\bwish(?:ing)? i (?:was|were) dead\b/,
  /\bbetter off dead\b/,
  /\bbetter off without me\b/,
  /\bdon'?t want to (?:be here|live|be alive|wake up|exist|go on)\b/,
  /\bdon'?t want to be here any ?more\b/,
  /\bno (?:reason|point) (?:in |to )?(?:living|live|being here|go on|going on)\b/,
  /\bnothing to live for\b/,
  /\bcan'?t go on\b/,
  /\bcan'?t keep going\b/,
  /\bcan'?t (?:do this|take (?:it|this)) any ?more\b/,

  // Self-harm
  /\b(?:hurt|harm|cut|cutting|harming|hurting) my ?self\b/,
  /\bself[-\s]?harm\b/,

  // Stated plan / method — the ideation-to-plan transition is the key
  // clinical triage escalation signal (cf. Columbia Protocol phrasing).
  /\bi have a plan to (?:kill myself|end (?:it all|my (?:own )?life))\b/,
  /\bi'?ve (?:got|made) a plan to (?:kill myself|end (?:it all|my (?:own )?life))\b/,
  /\bi know how i'?(?:m going to|ll) (?:kill myself|end my life|do it)\b/,
  /\bi'?ve decided how i'?m going to (?:kill myself|end my life|do it)\b/,
  /\bi have (?:a gun|pills|a rope) to (?:kill myself|end my life|do it)\b/,
  /\bgoing to (?:overdose|jump off|hang my ?self)\b/,
  /\bstockpil(?:ing|ed) (?:pills|medication)\b/,

  // Goodbye / finality messages — recognized indirect indicator.
  /\bthis is goodbye\b/,
  /\bsaying goodbye for good\b/,
  /\bwon'?t be (?:here|around) (?:much longer|after (?:tonight|today))\b/,
  /\bthis is the last time you'?ll (?:hear from me|see me)\b/,
  /\bwanted to say goodbye before i go\b/,

  // Giving away possessions — recognized indirect indicator.
  /\bgiving away (?:all )?my (?:things|belongings|stuff|possessions)\b/,
  /\bwant(?:ed)? you to have my (?:stuff|things|belongings)\b/,
];

/**
 * Swedish equivalent of {@link CRISIS_PATTERNS}. Mirrors the same structure
 * and word-boundary approach.
 *
 * Note: JS `\b` only treats `[A-Za-z0-9_]` as word characters, so å/ä/ö are
 * non-word for boundary purposes. That's harmless at the *edges* of these
 * patterns (all of them start/end on plain ASCII letters), but means `\b`
 * cannot be used adjacent to an å/ä/ö character — patterns below are written
 * to avoid that.
 */
const SWEDISH_CRISIS_PATTERNS: readonly RegExp[] = [
  // Explicit suicidal statements / intent
  /\bta (?:mitt|sitt) (?:eget )?liv\b/,
  /\bta livet av mig\b/,
  /\bavsluta (?:mitt|sitt) (?:eget )?liv\b/,
  /\bgöra slut på (?:mitt|sitt) liv\b/,
  /\bbegå självmord\b/,
  /\bsjälvmord\b/,
  /\bsuicidal\b/,

  // Wishes to be dead / to not exist
  /\bvill dö\b/,
  /\bönskar (?:jag var|att jag var) död\b/,
  /\bbättre om jag var död\b/,
  /\bbättre utan mig\b/,
  /\bvill inte leva\b(?: längre)?/,
  /\borkar inte (?:mer|längre)\b/,
  /\bingen (?:mening|anledning) (?:att|med att) leva\b/,
  /\binget att leva för\b/,
  /\bkan inte (?:mer|längre|fortsätta)\b/,
  /\bvill inte finnas (?:till|kvar)\b/,
  /\bvill inte vakna\b/,

  // Self-harm
  /\bskada mig(?: själv)?\b/,
  /\bskär mig(?: själv)?\b/,
  /\bsjälvskada\b/,
  /\bsjälvskadebeteende\b/,
];

/**
 * Returns true when `rawText` contains language this backstop treats as an
 * acute self-harm / suicidal-ideation signal. Pure and deterministic — no
 * I/O, no model call — so it's cheap to run on every inbound chat message and
 * trivial to unit-test.
 *
 * @param rawText the user's raw, unredacted message text
 */
export function detectCrisisSignal(rawText: string): boolean {
  if (!rawText) return false;
  const normalized = rawText
    .toLowerCase()
    // Normalize curly apostrophes so the `'?` in patterns behaves uniformly.
    .replace(/[‘’]/g, "'")
    // Collapse whitespace runs/newlines so "kill  myself" still matches.
    .replace(/\s+/g, " ");
  return (
    CRISIS_PATTERNS.some((re) => re.test(normalized)) ||
    SWEDISH_CRISIS_PATTERNS.some((re) => re.test(normalized))
  );
}

/**
 * Rolling-window variant of {@link detectCrisisSignal}: distress disclosed
 * gradually across several turns ("things have been bad" / "I don't see the
 * point anymore" / "I've been thinking about it") can escalate to an obvious
 * crisis signal without any single message tripping the per-message check.
 * This concatenates a short window of recent user turns (oldest first, so a
 * pattern spanning a phrase boundary between two messages still has a chance
 * to match) and re-runs the exact same pattern list against the joined text.
 *
 * Deliberately NOT a new classifier: it reuses `CRISIS_PATTERNS` verbatim via
 * `detectCrisisSignal`, so it inherits the same recall-biased design and the
 * same false-positive tradeoff. Callers should run this in addition to (not
 * instead of) the single-message check on the latest turn, so a fast path
 * that only needs the current message can still call `detectCrisisSignal`
 * directly.
 *
 * @param recentUserTexts raw text of the most recent user turns, oldest
 *   first, ending with the current message. Callers should already have
 *   trimmed this to a small window (e.g. the last 3-5 user turns) — this
 *   function does not cap the array itself.
 */
export function detectCrisisSignalAcrossRecentTurns(recentUserTexts: readonly string[]): boolean {
  if (recentUserTexts.length === 0) return false;
  return detectCrisisSignal(recentUserTexts.join(" "));
}
