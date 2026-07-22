import { pricingUrl } from "./site-url";

/**
 * Shared upsell copy for the read/access tools gated to the paid Deep
 * Analytics plan (recall, session browsing/reading, analysis).
 *
 * The Free plan is one-shot help only — looking up and working through
 * techniques. Everything that accumulates is paid to *access*, but the
 * write tools (save_conversation_summary, checkins_save) are NOT gated: a
 * free user's data still records silently in the background. This message
 * therefore just upsells access, without claiming nothing is stored.
 */
export function paidUpsellMessage(capability: string): string {
  return (
    `${capability} is part of the paid Deep Analytics plan and isn't included on ` +
    "the Free plan, which covers looking up and working through techniques. " +
    `Upgrade at ${pricingUrl()} to unlock memory across conversations, mood ` +
    "check-ins, session history and analysis, AI insights, and in-app chat. " +
    "techniques_search and techniques_get stay available on the Free plan either way."
  );
}
