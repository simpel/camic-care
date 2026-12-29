import { expect, test } from "vitest";
import { MARKETS } from "../markets.ts";
import { Help, helpFor } from "./help.ts";

// "Get help" has to work without a connection and before anyone has signed in, so the iPhone app carries its own copy.
// After changing a text or number: pnpm vitest run packages/core/src/safety/help.test.ts -u
test("the iPhone app has the same help texts and numbers", async () => {
  const copy = Object.fromEntries([...MARKETS, null].map((market) => [market ?? "other", Help.shape.kind.options.map((kind) => helpFor(kind, market))]));
  await expect(`${JSON.stringify(copy, null, 2)}\n`).toMatchFileSnapshot("../../../../apps/ios/App/Help/help.json");
});
