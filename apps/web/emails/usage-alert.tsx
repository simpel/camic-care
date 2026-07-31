import { Button, Heading, Text } from "@react-email/components";
import * as React from "react";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";

export type UsageAlertEmailProps = {
	/** Usage so far this period, pre-formatted as money (e.g. "$4.35"). */
	usedLabel: string;
	/** The allowance the plan includes, pre-formatted (e.g. "$5.40"). */
	includedLabel: string;
	/** When the allowance resets, already formatted for a reader. */
	periodEndLabel: string;
	/** Absolute URL to /you/billing. */
	billingUrl: string;
	/** Absolute URL to /you/settings (email preferences). */
	settingsUrl: string;
};

/**
 * Heads-up that this period's included AI usage is running out — sent once
 * per billing period (see app/api/cron/usage-alerts).
 *
 * Transactional, so it carries **no unsubscribe link**: it's a notice about
 * the plan the recipient is paying for, arriving early enough to do something
 * about (ease off, or just expect the pause) rather than after chat has
 * already stopped answering. There's no extra-usage upsell here — the plan is
 * flat-rate, so running out simply means a pause until the reset, never an
 * unexpected charge.
 */
export function UsageAlertEmail({
	usedLabel,
	includedLabel,
	periodEndLabel,
	billingUrl,
	settingsUrl,
}: UsageAlertEmailProps) {
	return (
		<EmailLayout
			previewText={`You've used ${usedLabel} of your ${includedLabel} of AI usage this period.`}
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
				You&rsquo;re near this period&rsquo;s AI usage
			</Heading>

			<Text style={{ fontSize: 16, lineHeight: "1.6", color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
				You&rsquo;ve used {usedLabel} of the {includedLabel} of AI usage included in your plan
				this period. It resets on {periodEndLabel}.
			</Text>

			<Text style={{ fontSize: 16, lineHeight: "1.6", color: EMAIL_COLORS.foreground, margin: "0 0 24px" }}>
				When it runs out, chat and insights pause until the reset — nothing else changes, and
				there&rsquo;s nothing to pay.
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
