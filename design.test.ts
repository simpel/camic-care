import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// The parts of DESIGN.md that a script can check. Each message says what to do instead, for whoever reads the failure.
type Rule = { never: RegExp; instead: string };

const SWIFT: Rule[] = [
  { never: /\bColor\((?:hex|red|white|hue|\.)|\bColor\.(?!clear\b)\w+|#colorLiteral|foregroundStyle\(\.(?:red|blue|green|orange|yellow|purple|pink|teal|mint|indigo|brown|black|gray)\)/, instead: "Take the colour from Look." },
  { never: /Gradient|\.shadow\(|\.blur\(|\.glassEffect|\.shimmer/, instead: "No gradients, shadows, blur or glass of our own." },
  { never: /\.custom\(|\.system\(size:/, instead: "Take the font from Look, or use a text style such as .subheadline." },
  { never: /\.textCase\(\.uppercase\)|"sparkles?"|"wand\./, instead: "No capitals, and no sparkles for AI." },
  { never: /ScrollView\(\.horizontal\).*(?:card|Card)|scrollTargetBehavior/, instead: "No carousels. Show the one that matters, or a list." },
];
const CSS: Rule[] = [
  { never: /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\(/i, instead: "Take the colour from :root in style.css." },
  { never: /gradient\(|box-shadow|text-shadow|backdrop-filter|text-transform:\s*uppercase/, instead: "No gradients, shadows, blur or capitals." },
];
const EMOJI: Rule = { never: /\p{Emoji_Presentation}/u, instead: "No emoji." };

function broken(files: string[], rules: Rule[], skip: (line: string) => boolean = () => false) {
  return files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, i) => (skip(line) ? [] : rules.filter((rule) => rule.never.test(line)).map((rule) => `${file}:${i + 1} ${rule.instead}`))),
  );
}

it("the iPhone app keeps to DESIGN.md", () => {
  const files = globSync("apps/ios/App/**/*.swift").filter((file) => !file.endsWith("/Look.swift"));
  expect(files.length).toBeGreaterThan(10);
  expect(broken(files, [...SWIFT, EMOJI])).toEqual([]);
});

it("the website keeps to DESIGN.md", () => {
  const files = globSync("apps/site/app/**/*.css");
  expect(files.length).toBeGreaterThan(0);
  // A line that names a colour is where the colours are decided.
  expect(broken(files, [...CSS, EMOJI], (line) => /^\s*--[a-z-]+:/.test(line))).toEqual([]);
  expect(broken(globSync("apps/site/{app,components}/**/*.tsx"), [EMOJI, { never: /style=\{\{/, instead: "Put it in style.css." }])).toEqual([]);
});
