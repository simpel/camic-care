import { describe, expect, it } from "vitest";
import { HOTLINE_TEXT } from "./hotlines";
import { __TESTING__, verifyCrisisReply } from "./crisis-compliance";

describe("verifyCrisisReply", () => {
  // Canary: if hotlines.ts ever changes a number or URL without this file's
  // hand-picked markers being updated to match, this fails loudly instead of
  // the compliance check silently under-verifying forever.
  it("keeps its markers in sync with the current hotline table", () => {
    for (const marker of __TESTING__.HOTLINE_MARKERS) {
      expect(HOTLINE_TEXT.toLowerCase()).toContain(marker.toLowerCase());
    }
  });

  it("leaves a reply that already surfaced every resource marker unchanged", () => {
    const reply =
      "That sounds really hard. You can call or text 988, reach Samaritans at 116 123, " +
      "or find a local line at findahelpline.com. I'm here with you.";

    const result = verifyCrisisReply(reply);

    expect(result.compliant).toBe(true);
    expect(result.text).toBe(reply);
  });

  it("matches markers case-insensitively", () => {
    const reply = "Call or text 988. Samaritans: 116 123. FindAHelpline.Com has more.";

    const result = verifyCrisisReply(reply);

    expect(result.compliant).toBe(true);
    expect(result.text).toBe(reply);
  });

  it("flags a reply missing even one expected marker as non-compliant", () => {
    // Mentions 988 but never the UK line or the international fallback.
    const reply = "I hear you. Please call or text 988 right now.";

    const result = verifyCrisisReply(reply);

    expect(result.compliant).toBe(false);
  });

  it("appends the fallback block after the model's own reply, never replacing it", () => {
    const reply = "I hear you, and I'm glad you told me.";

    const result = verifyCrisisReply(reply);

    expect(result.compliant).toBe(false);
    expect(result.text.startsWith(reply)).toBe(true);
    expect(result.text).toContain(HOTLINE_TEXT);
  });

  it("produces just the fallback block for an empty reply", () => {
    const result = verifyCrisisReply("");

    expect(result.compliant).toBe(false);
    expect(result.text).toContain(HOTLINE_TEXT);
    expect(result.text.startsWith("\n")).toBe(false);
  });

  it("trims trailing whitespace from the model's reply before appending", () => {
    const result = verifyCrisisReply("I hear you.   \n\n  ");

    expect(result.text.startsWith("I hear you.")).toBe(true);
    expect(result.text).not.toContain("you.   \n\n  \n\n");
  });

  it("never shortens the model's reply, compliant or not", () => {
    const compliantReply = "call or text 988, 116 123, findahelpline.com";
    const nonCompliantReply = "I'm really sorry you're feeling this way.";

    expect(verifyCrisisReply(compliantReply).text.length).toBeGreaterThanOrEqual(compliantReply.length);
    expect(verifyCrisisReply(nonCompliantReply).text.length).toBeGreaterThan(nonCompliantReply.length);
  });
});
