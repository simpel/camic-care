import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { tools } from "./tools/index.ts";
import { helpFor } from "./safety/help.ts";

const site = new URL("../../../apps/site/public/", import.meta.url);

/** Camic Care isn't therapy, and calling it that has legal consequences in several places. */
it("never calls itself therapy", () => {
  const shown = [
    ...readdirSync(site).filter((file) => file.endsWith(".html")).map((file) => readFileSync(new URL(file, site), "utf8")),
    ...tools.map((tool) => tool.description),
    ...(["teen_at_risk", "writer_at_risk", "teen_hurt", "writer_hurt", "eating_disorder"] as const).map((kind) => JSON.stringify(helpFor(kind, null))),
  ];
  for (const text of shown) expect(text).not.toMatch(/therap/i);
});
