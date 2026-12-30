import type { Market } from "../markets.ts";

/** Made-up parents to sign in as on your own computer, each at a different point in the app. `pnpm db:seed` makes them. */
export type Person = { id: string; email: string; name: string; about: string; market: Market | null; /** Hasn't been through the first questions. */ isNew: boolean };

const person = (id: string, name: string, about: string, market: Market | null, isNew = false): Person => ({ id: `dev-${id}`, email: `${id}@dev.example.com`, name, about, market, isNew });

export const PEOPLE = {
  nina: person("nina", "Nina", "Just signed up, nothing saved", null, true),
  ellen: person("ellen", "Ellen", "First week: one teen, a chat left halfway", "GB"),
  johan: person("johan", "Johan", "Four weeks in: time to look back, Swedish help lines", "SE"),
  maria: person("maria", "Maria", "Three months in: two teens, goals, patterns, what has helped", "GB"),
  sam: person("sam", "Sam", "Paused: a crisis is open, so no chats", "US"),
} as const satisfies Record<string, Person>;
