import { pricingUrl } from "./site-url";

/**
 * Shared upsell copy for the memory/analysis tools that are gated to the
 * paid plan. Everything these tools would have read (sessions, mood
 * check-ins, technique usage) keeps saving in the background regardless of
 * plan — save_conversation_summary and checkins_save are never gated — so
 * the message is honest that nothing is lost, only unavailable until upgrade.
 */
export function paidMemoryUpsellMessage(capability: string): string {
  return (
    `${capability} is part of the paid Deep Analytics plan and isn't included on ` +
    "the Free plan. Nothing is lost in the meantime — sessions, mood check-ins, " +
    "and technique usage all keep saving in the background — so upgrading at " +
    `${pricingUrl()} unlocks the full history at once, along with AI insights ` +
    "and in-app chat. techniques_search and techniques_get stay available on " +
    "the Free plan either way."
  );
}
