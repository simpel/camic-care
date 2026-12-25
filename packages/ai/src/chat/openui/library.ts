import {
  createLibrary,
  createParser,
  defineComponent,
  generateSystemPrompt,
  type ElementNode,
  type LibrarySpec,
} from "@openuidev/lang-core";
import { z } from "zod/v4";
import { REPLY_COMPONENTS, REPLY_ROOT, REPLY_ROOT_DESCRIPTION } from "./components";

const components = Object.entries(REPLY_COMPONENTS).map(([name, { description, props }]) =>
  defineComponent({ name, description, props: props as z.ZodObject, component: null }),
);

const root = defineComponent({
  name: REPLY_ROOT,
  description: REPLY_ROOT_DESCRIPTION,
  props: z.object({
    children: z.array(z.union(components.map((c) => c.ref) as [z.ZodType, z.ZodType])),
  }),
  component: null,
});

const library = createLibrary({ root: REPLY_ROOT, components: [root, ...components] });
const spec = library.toSpec() as LibrarySpec;
const parser = createParser(library.toJSONSchema(), REPLY_ROOT);

/** The part of the system prompt that teaches the reply format. Generated from
 * the component list, so it cannot describe one that does not exist. */
export function buildReplyFormatPrompt(): string {
  return generateSystemPrompt({
    library: spec,
    promptOptions: {
      preamble:
        "How to write a reply. Everything you say reaches the person through a small UI language. Your final message is a program in it and nothing else: no prose outside it, no code fence.",
      additionalRules: [
        "Look things up first. Call any tools you need, and only then write the program, once.",
        "Always start with `root = Reply([...])` whose first item is a Text.",
        "Keep each string on one line; use \\n\\n for a paragraph break and escape double quotes.",
        "Never write a number from their data into a Text when a component shows it. Say what it means instead.",
        "Never put a question with Choices and a MoodCheckin in the same reply: one question at a time.",
      ],
      examples: [
        'root = Reply([say, next])\nsay = Text("That meeting is still sitting with you. What part of it keeps coming back?")\nnext = Choices(["What I said", "How they looked at me", "I\'d rather talk about something else"])',
        'root = Reply([say, chart])\nsay = Text("The middle of the month was heavier, and it has eased since. Does that match how it felt?")\nchart = MoodTrend(30)',
        'root = Reply([Text("Sleep has been rough all week, then. How are you doing right now?"), MoodCheckin("Where are you at?")])',
      ],
      toolCalls: false,
      bindings: false,
    },
  });
}

/** Whether a text part is a reply program rather than ordinary prose. Replies
 * from before the format, session turns, and crisis replies are prose. */
export function isReplyProgram(text: string): boolean {
  return PROGRAM_START.test(text);
}

const PROGRAM_START = new RegExp(`^[ \\t]*root[ \\t]*=[ \\t]*${REPLY_ROOT}\\(`, "m");

/**
 * Splits a text part into the prose before the program and the program itself.
 * Models sometimes say a line before starting it, or fence it, however plainly
 * they are told not to; both still have to reach the screen as intended.
 */
export function splitReply(text: string): { prose: string; program: string | null } {
  const start = text.search(PROGRAM_START);
  if (start === -1) return { prose: text, program: null };
  return {
    prose: text.slice(0, start).replace(/```[\w-]*[ \t]*\n?\s*$/, "").trim(),
    program: text.slice(start).replace(/\n?```\s*$/, ""),
  };
}

function isNode(value: unknown): value is ElementNode {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "element";
}

/** Reads the words out of one component. What only the app knows (a chart's
 * values) is named, not invented. */
function wordsOf(node: ElementNode): string {
  const props = node.props as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  switch (node.typeName) {
    case REPLY_ROOT:
      return (Array.isArray(props.children) ? props.children : [])
        .filter(isNode)
        .map(wordsOf)
        .filter(Boolean)
        .join("\n\n");
    case "Text":
      return text(props.content);
    case "MoodCheckin":
      return text(props.question);
    case "SessionSuggestion":
      return text(props.reason) && `Suggested a session (${text(props.slug)}): ${text(props.reason)}`;
    case "Choices":
      return Array.isArray(props.options)
        ? `(Offered: ${props.options.filter((o) => typeof o === "string").join(" / ")})`
        : "";
    default:
      return `(Showed: ${node.typeName})`;
  }
}

/**
 * A reply as plain words, for everything that reads the conversation as text:
 * summaries, recaps, topic detection, evals, the MCP surface. Prose passes
 * through untouched, and a program too broken to parse falls back to its own
 * string literals so what was said is never lost.
 */
export function replyToPlainText(text: string): string {
  const { prose, program } = splitReply(text);
  if (program === null) return text;
  return [prose, wordsOfProgram(program)].filter(Boolean).join("\n\n");
}

function wordsOfProgram(program: string): string {
  try {
    const { root: node } = parser.parse(program);
    const words = node ? wordsOf(node) : "";
    if (words) return words;
  } catch {
    // Fall through to the literals.
  }
  return literalsOf(program).join("\n\n");
}

function literalsOf(source: string): string[] {
  return [...source.matchAll(/"(?:[^"\\]|\\.)*"/g)].flatMap(([literal]) => {
    try {
      const value = (JSON.parse(literal) as string).trim();
      return value ? [value] : [];
    } catch {
      return [];
    }
  });
}

/** Component names used in a reply, for checks that care what was shown. */
export function componentsIn(text: string): string[] {
  const { program } = splitReply(text);
  if (program === null) return [];
  const names: string[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!isNode(value)) return;
    names.push(value.typeName);
    Object.values(value.props).forEach(visit);
  };
  visit(parser.parse(program).root);
  return names;
}

type Arg = string | number | readonly string[];

/** Writes a reply program for something the app says itself (the opening, a
 * shortcut), so it is stored and drawn exactly like the assistant's own. */
export function writeReply(
  items: readonly { component: keyof typeof REPLY_COMPONENTS; args?: readonly Arg[] }[],
): string {
  const calls = items.map(
    ({ component, args = [] }) =>
      `${component}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`,
  );
  return `root = ${REPLY_ROOT}([${calls.join(", ")}])`;
}
