import { pricingUrl } from "./site-url";

/**
 * Shared out-of-credits copy for the read/access tools gated to LLM usage
 * (currently just `insights_deep` — see `insights-deep.ts`).
 *
 * There is no free/paid feature split anymore: every user can use every
 * tool. The only remaining gate is AI credits — an LLM-costing call debits
 * `BillingAccount.creditMilliBalance`, and a zero balance blocks further LLM use
 * until the next period (or an upgrade). This message therefore frames the
 * block as "out of credits", not "not on your plan".
 */
export function outOfCreditsMessage(capability: string): string {
  return (
    `${capability} needs AI credits, and this account is out for the current period. ` +
    `Upgrade at ${pricingUrl()} for more credits, or wait for the next billing period ` +
    "to reset. Everything else here — techniques, memory, mood check-ins, session " +
    "history and analysis, and goal tracking — stays available either way."
  );
}
