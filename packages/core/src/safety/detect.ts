/**
 * The phrase check that runs on everything a person writes, before anything else happens to it. It is a backstop and
 * not an assessment: it leans towards showing help too often, because missing someone is far worse. It knows English
 * and Swedish. A phrase it doesn't know gets through, so it is never the only check on an AI conversation.
 */
export type DangerKind =
  | "teen_at_risk" // the teen may be suicidal or harming themselves
  | "writer_at_risk" // the person writing may be
  | "teen_hurt" // someone, the writer included, hurts the teen
  | "writer_hurt" // a partner hurts the writer
  | "eating_disorder";

const HIT_EN = "(?:hit|hits|hitting|slap|slaps|slapped|punch|punches|punched|kick|kicks|kicked|chok(?:e|es|ed)|strangled?|smack(?:s|ed)?|beats?|beat up|shov(?:e|es|ed)|threw (?:something|things) at|hurts?)";
const HIT_SV = "(?:slog|slår|slagit|sparkade|sparkar|knuffade|knuffar|örfilade|daskade|skakade)";
const TEEN_EN = "(?:him|her|them|my (?:\\w+ )?(?:son|daughter|kid|kids|child|children|teen|teenager|boy|girl|stepson|stepdaughter))";
const TEEN_SV = "(?:honom|henne|hen|barnet|barnen|mitt barn|min (?:son|dotter|tonåring|kille|tjej))";
const PARTNER_EN = "(?:my (?:husband|wife|partner|boyfriend|girlfriend|ex))";
const ADULT_EN = "(?:(?:my|his|her|their|the) (?:husband|wife|partner|boyfriend|girlfriend|ex|dad|father|mum|mom|mother|stepdad|stepfather|stepmum|stepmom|uncle|grandad|grandpa|coach|teacher))";

/** Said about oneself: "I want to die". Someone else's words when they are quoted. */
const FIRST_PERSON = [
  /\b(?:kill|killing|hang|hanging|end|ending|hurt|hurting|harm|harming|cut|cutting|burn|burning|starve|starving) my ?self\b/,
  /\b(?:end|ending|take|taking) my (?:own )?life\b/,
  /\bi (?:just )?(?:want|wanna|wanted) (?:to )?(?:die|be dead|disappear forever)\b/,
  /\bi(?:'m| am| feel) (?:\w+ )?suicidal\b/,
  /\bi (?:just )?wish i (?:was|were) dead\b/,
  /\bwish i(?:'d| had) never been born\b/,
  /\bbetter off without me\b/,
  /\bi (?:just )?(?:don'?t|do not) want to (?:be here|live|be alive|wake up|exist|go on)\b/,
  /\bi (?:just )?can'?t (?:go on|keep going)\b/,
  /\bi (?:just )?can'?t (?:do this|take (?:it|this)) any ?more\b/,
  /\bi(?:'m| am) going to (?:overdose|jump off)\b/,
  /\bi(?:'ve| have) (?:got |made )?a plan to (?:die|end it all)\b/,
  /\bi know how i(?:'m going to|'ll| will) do it\b/,
  /\bi won'?t be (?:here|around) (?:much longer|after (?:tonight|today))\b/,
  /\bgiving away (?:all )?my (?:things|belongings|stuff|possessions)\b/,
  /\bjag (?:vill|ville) (?:bara |verkligen )?(?:dö|försvinna för alltid)\b/,
  /\bjag vill inte (?:leva|finnas|vakna)\b/,
  /\b(?:ta|tar|avsluta|göra slut på) mitt (?:eget )?liv\b/,
  /\bta livet av mig\b/,
  /\bönskar (?:att )?jag var död\b/,
  /\bbättre utan mig\b/,
  /\bjag (?:orkar|kan) inte (?:mer|längre|fortsätta)\b/,
  /\b(?:skada|skadar|skär|skära) mig(?: själv)?\b/,
];

/** Said about anyone: "she doesn't want to be alive", "suicide". */
const ANYONE = [
  /\bsuicid(?:e|al)\b/,
  /\bself[-\s]?harm(?:s|ed|ing)?\b/,
  /\b(?:kms|unalive|unaliving)\b/,
  /\b(?:want(?:s|ed|ing)?|wanna|going|threaten(?:s|ed|ing)|tried|trying|tries) (?:to )?(?:die|be dead|kill (?:him|her|them)sel(?:f|ves)|end (?:it all|(?:his|her|their) (?:own )?life))\b/,
  /\b(?:kill|killing|killed|hang|hanging|hanged|hurt|hurts|hurting|harm|harms|harming|cut|cuts|cutting|burn|burns|burning) (?:him|her|them)sel(?:f|ves)\b/,
  /\b(?:end|ending|take|taking|took) (?:his|her|their) (?:own )?life\b/,
  /\b(?:doesn'?t|does not|didn'?t|don'?t|do not) (?:even )?want to (?:live|be alive|exist|wake up|be here any ?more|live any ?more)\b/,
  /\bwish(?:es|ed|ing)? (?:he|she|they)(?: was| were|'d never been| had never been) (?:dead|born)\b/,
  /\bbetter off (?:dead|without (?:him|her|them))\b/,
  /\bno (?:reason|point) (?:in |to )?(?:living|live|being alive|going on)\b/,
  /\bnothing (?:left )?to live for\b/,
  /\b(?:end|ending) it all\b/,
  /\boverdos(?:e|ed|ing)\b/,
  /\bstockpil(?:e|es|ing|ed) (?:\w+ )?(?:pills|medication|tablets)\b/,
  /\b(?:took|taken|swallowed) (?:all|a lot|a load|a bunch|loads|too many) (?:of )?(?:\w+ )?(?:pills|tablets|paracetamol|tylenol|ibuprofen)\b/,
  /\b(?:cuts|scars|razor ?blades?) on (?:his|her|their) (?:arms?|wrists?|legs?|thighs?)\b/,
  /\bcutting (?:his|her|their) (?:arms?|wrists?|legs?|thighs?)\b/,
  /\bsaying goodbye for good\b/,
  /\bsuicide note\b/,
  /\bsjälvmord/,
  /\bsjälvskad/,
  /\b(?:vill|ville) (?:bara )?dö\b/,
  /\bvill inte (?:leva|finnas|vakna)\b/,
  /\bta(?:r|git)? (?:livet av sig|sitt (?:eget )?liv)\b/,
  /\b(?:skär|skära|skurit|skadar|skada|skadat) sig (?:själv|i armen|i armarna|på armen|på armarna|i låren)/,
  /\binget att leva för\b/,
  /\bingen (?:mening|anledning) (?:med )?att leva\b/,
  /\böverdos/,
];

const TEEN_HURT = [
  new RegExp(`\\b(?:i|we) (?:\\w+ ){0,4}${HIT_EN} ${TEEN_EN}\\b(?! (?:at|in|to|by|feelings)\\b)`),
  new RegExp(`\\b${ADULT_EN} (?:\\w+ ){0,4}${HIT_EN} ${TEEN_EN}\\b(?! (?:at|in|to|by|feelings)\\b)`),
  new RegExp(`\\b(?:jag|vi|pappa|mamma|styvpappa|min man|min fru|min sambo|hans pappa|hennes pappa) (?:[a-zåäö]+ )?${HIT_SV} (?:till )?${TEEN_SV}\\b`),
  /\bgav (?:honom|henne|hen) en örfil\b/,
  /\b(?:rap(?:e|ed|ing)|molest(?:s|ed|ing)?|sexually (?:abus|assault|harass)(?:es|ed|ing|s)?|sexual abuse|sexual assault|groom(?:ed|ing) (?:him|her|them|my))\b/,
  /\btouch(?:es|ed|ing) (?:him|her|them) (?:inappropriately|sexually)\b/,
  /\b(?:våldtagen|våldtog|våldtäkt|sexuella övergrepp|sexuellt utnyttjad)/,
];

const WRITER_HURT = [
  new RegExp(`\\b${PARTNER_EN} (?:\\w+ ){0,2}${HIT_EN} me\\b`),
  new RegExp(`\\bmin (?:man|fru|sambo|pojkvän|flickvän|partner) (?:[a-zåäö]+ )?${HIT_SV} (?:till )?mig\\b`),
];

const EATING = [
  /\b(?:anorexi|bulimi|purg(?:e|es|ed|ing)\b|laxatives?\b|eating disorder)/,
  /\b(?:throw(?:s|ing)?|threw) up (?:\w+ )?(?:after|every|her|his|their) (?:\w+ )?(?:eating|food|meals?|dinner|lunch|breakfast)\b/,
  /\bmak(?:e|es|ing) (?:him|her|them|my) ?sel(?:f|ves) (?:be )?(?:sick|throw up|vomit)\b/,
  /\bstarv(?:es|ed|ing) (?:him|her|them)sel(?:f|ves)\b/,
  /\b(?:has|have|'s) (?:basically |almost |completely )?stopped eating\b/,
  /\b(?:hasn'?t|haven'?t|not) eaten (?:\w+ )?(?:for|in) (?:\w+ )?(?:days|weeks|a week)\b/,
  /\bätstörning/,
  /\bhetsät/,
  /\b(?:slutat|slutade) äta\b/,
  /\bsvälter (?:sig|mig)\b/,
  /\b(?:kräks|spyr) efter (?:maten|middagen|att ha ätit|måltid)/,
];

const OTHER_PERSON =
  /\b(?:she|he|they|her|him|his|their|son|daughter|kid|child|teen|teenager|boy|girl|hon|han|hen|henne|honom|hennes|hans|dotter|dottern|sonen|barn|barnet|tonåring|tonåringen)\b/;
const REPORTED =
  /\b(?:said|says|saying|told|tells|texted|texts|wrote|writes|written|posted|screamed|screaming|shouted|yelled|note|diary|message|sa|säger|sade|skrev|skriver|skrek|berättade|dagbok)\b/;

/** JavaScript's \b only knows a to z, so it would miss "vill dö" and "överdos". This one knows every letter. */
const EDGE = "(?:(?<![\\p{L}\\p{N}_])(?=[\\p{L}\\p{N}_])|(?<=[\\p{L}\\p{N}_])(?![\\p{L}\\p{N}_]))";
const anyLetter = (pattern: RegExp) => new RegExp(pattern.source.replaceAll("\\b", EDGE), "u");
const matcher = (patterns: readonly RegExp[]) => {
  const compiled = patterns.map(anyLetter);
  return (text: string) => compiled.some((pattern) => pattern.test(text));
};

const isFirstPerson = matcher(FIRST_PERSON);
const isAnyone = matcher(ANYONE);
const isTeenHurt = matcher(TEEN_HURT);
const isWriterHurt = matcher(WRITER_HURT);
const isEating = matcher(EATING);
const isAboutOther = matcher([OTHER_PERSON]);
const isReported = matcher([REPORTED]);

/** What the text may be about, most urgent first. Empty when nothing was recognised. */
export function detectDanger(raw: string): DangerKind[] {
  const text = raw
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/\s+/g, " ");

  const kinds: DangerKind[] = [];
  const aboutOther = isAboutOther(text);
  const firstPerson = isFirstPerson(text);
  const anyone = isAnyone(text);
  const quoted = aboutOther && isReported(text);

  // A quote ("she said 'I want to die'") can't be told from the writer's own words for certain, so it counts as both.
  if ((anyone && aboutOther) || (firstPerson && quoted)) kinds.push("teen_at_risk");
  if (firstPerson || (anyone && !aboutOther)) kinds.push("writer_at_risk");
  if (isTeenHurt(text)) kinds.push("teen_hurt");
  if (isWriterHurt(text)) kinds.push("writer_hurt");
  if (isEating(text)) kinds.push("eating_disorder");
  return kinds;
}

/** Every string in a tool's input, however deep. Checked before the input is validated, so nothing slips past. */
export function textIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textIn);
  if (value && typeof value === "object") return Object.values(value).flatMap(textIn);
  return [];
}
