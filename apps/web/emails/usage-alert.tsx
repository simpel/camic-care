import { Button, Heading, Text } from "@react-email/components";
import * as React from "react";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type UsageAlertEmailProps = {
	/** Whole credits remaining right now — `Entitlements.creditsBalance`
	 * (`@repo/billing`'s `getEntitlements`), already floored down from the
	 * internal millicredit balance. Never pass a raw
	 * `BillingAccount.creditMilliBalance` here directly. */
	creditsBalance: number;
	/** The active tier's monthly credit grant. */
	tierCredits: number;
	/** When credits top back up, already formatted for a reader. */
	periodEndLabel: string;
	/** Absolute URL to /profile/billing. */
	billingUrl: string;
	/** Absolute URL to /profile/settings (email preferences). */
	settingsUrl: string;
};

/**
 * Heads-up that this period's credits are running low — sent once per
 * billing period (see app/api/cron/usage-alerts).
 *
 * Transactional, so it carries **no unsubscribe link**: it's a notice about
 * the plan the recipient is paying for, arriving early enough to do something
 * about (ease off, or just expect the pause) rather than after chat has
 * already stopped answering. There's no extra-usage upsell here — credits
 * running out simply means a pause until the reset, never an unexpected
 * charge (see docs/plans/credits-billing-migration.md — credits either exist
 * or they don't, there's no billed overage).
 */
export function UsageAlertEmail({
	creditsBalance,
	tierCredits,
	periodEndLabel,
	billingUrl,
	settingsUrl,
}: UsageAlertEmailProps) {
	return (
		<EmailLayout
			previewText={`You have ${creditsBalance} of your ${tierCredits} credits left this period.`}
			settingsUrl={settingsUrl}
			settingsLabel="Email preferences"
			disclaimer={
				<>
					You&rsquo;re getting this because it affects the plan you&rsquo;re paying for — it
					isn&rsquo;t a marketing email, and there&rsquo;s nothing to unsubscribe from.
				</>
			}
		>
			<Heading as="h1" style={{ fontSize: 22, color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
				You&rsquo;re running low on credits
			</Heading>

			<Text style={{ fontSize: 16, lineHeight: "1.6", color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
				You have {creditsBalance} of your {tierCredits} credits left this period. It resets on{" "}
				{periodEndLabel}.
			</Text>

			<Text style={{ fontSize: 16, lineHeight: "1.6", color: EMAIL_COLORS.foreground, margin: "0 0 24px" }}>
				When your credits run out, chat and insights pause until the reset — nothing else
				changes, and there&rsquo;s nothing to pay.
			</Text>

			<Button
				href={billingUrl}
				style={{
					backgroundColor: EMAIL_COLORS.accent,
					color: EMAIL_COLORS.accentForeground,
					fontSize: 16,
					fontWeight: 600,
					padding: "12px 20px",
					textDecoration: "none",
					display: "inline-block",
				}}
			>
				See your usage
			</Button>
		</EmailLayout>
	);
}
