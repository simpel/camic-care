import { readFile } from "node:fs/promises";

// The drawings that are always there, taken from the prototype. The files are in drawn/, and the iPhone app comes with
// a copy of that folder. New ones that the AI draws are made to look like these.

/** Objects, one at a time, with the words that make us pick one when the AI hasn't chosen. */
export const THINGS = {
  door: /\b(?:doors?|(?:her|his|their) (?:bed)?room)\b/i,
  phone: /\b(?:phones?|mobile|screens?|texts?|messages?|snapchat|instagram|tiktok|games?|gaming)\b/i,
  bag: /\b(?:school|bag|backpack)\b/i,
  plate: /\b(?:dinner|lunch|breakfast|supper|meals?|table)\b/i,
  sofa: /\b(?:sofa|couch|living room)\b/i,
  car: /\b(?:car|drive|driving|drove)\b/i,
  book: /\b(?:homework|tests?|exams?|grades?|essay|studying)\b/i,
  clock: /\b(?:late|midnight|curfew|bedtime|on time)\b/i,
  stairs: /\b(?:stairs|upstairs|downstairs)\b/i,
  tent: /\b(?:tent|camping|weekend|trip|holidays?)\b/i,
  mug: /\b(?:tea|coffee|cocoa|warm to drink)\b/i,
} as const;
export type Thing = keyof typeof THINGS;

/** Places for the top of Home, with what the AI is told that they show. */
export const SCENES = {
  kitchen: "a kitchen table by a window, with two warm mugs",
  chair: "an empty chair at the kitchen table with a hooded jacket over it, food on a plate and a warm mug",
  "living-room": "a sofa with a blanket in lamplight, and a warm mug at each end of the rug",
  hall: "a hallway with a jacket on its hook, a school bag and a pair of shoes",
  "open-door": "a dark hallway outside a half-open bedroom door, with light coming out",
  "night-kitchen": "a kitchen table at night with two empty mugs",
} as const;
export type Scene = keyof typeof SCENES;
/** Where the text on top has to be light. Everything the AI draws has a light wall. */
export const isDark = (scene: string) => scene === "open-door" || scene === "night-kitchen";

export type Kind = "thing" | "scene";

export const isDrawn = (kind: Kind, name: string) => Object.hasOwn(kind === "thing" ? THINGS : SCENES, name);

/** Only for a name that isDrawn: it goes in a path. */
export const drawnFile = (kind: Kind, name: string) => readFile(new URL(`./drawn/${kind}s/${name}.png`, import.meta.url));

/** The first of our things that is mentioned, which is often what it was about. */
export function thingIn(...texts: string[]): Thing | null {
  for (const text of texts) {
    const found = Object.entries(THINGS).flatMap(([name, words]) => {
      const at = text.search(words);
      return at < 0 ? [] : [{ name: name as Thing, at }];
    });
    if (found.length) return found.sort((a, b) => a.at - b.at)[0]!.name;
  }
  return null;
}
