import { expect, it } from "vitest";
import { withoutContactDetails } from "./ask.ts";

it("removes contact details and leaves the rest", () => {
  expect(withoutContactDetails("Write to ella@example.com or call 070-123 45 67, she is @ella.k on insta")).toBe(
    "Write to [email] or call [phone], she is [account] on insta",
  );
  expect(withoutContactDetails("It happened 2026-12-29 at 22:30, she is 14")).toBe("It happened 2026-12-29 at 22:30, she is 14");
});
