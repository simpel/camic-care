import { pricingUrl } from "./site-url";

/**
 * Shared upsell copy for every tool gated to the paid Deep Analytics plan.
 *
 * The Free plan is one-shot help only — looking up and working through
 * techniques. Everything that persists or accumulates (memory across
 * conversations, mood check-ins, session history/analysis, AI insights,
 * in-app chat) is paid, and the *write* tools are gated too: a free user's
 * call returns this message instead of saving anything. So the copy makes
 * no "your history is waiting" promise — nothing is stored until upgrade.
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
