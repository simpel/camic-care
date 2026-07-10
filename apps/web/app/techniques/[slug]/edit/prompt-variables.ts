const HANDLEBARS_BLOCK_KEYWORDS = new Set(["if", "unless", "each", "with"]);

export function extractPromptVariables(prompt: string): string[] {
  const names = new Set<string>();

  for (const match of prompt.matchAll(/\{\{\{?\s*([^}]+?)\s*\}?\}\}/g)) {
    const inner = match[1]!.trim();
    if (inner.startsWith("/") || inner === "else") {
      continue;
    }

    const isBlock = inner.startsWith("#");
    const words = inner.replace(/^#/, "").split(/\s+/);
    const keyword = words[0]!;

    const candidate = isBlock
      ? HANDLEBARS_BLOCK_KEYWORDS.has(keyword)
        ? words[1]
        : undefined
      : keyword;

    if (candidate && candidate !== "this") {
      names.add(candidate.split(".")[0]!);
    }
  }

  return [...names];
}
