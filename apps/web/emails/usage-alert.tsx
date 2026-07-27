import { Button, Heading, Text } from "@react-email/components";
import * as React from "react";
import { EMAIL_COLORS, EmailLayout } from "./components/layout";
import type { AlertKind } from "@/app/api/cron/usage-alerts/thresholds";

export type UsageAlertEmailProps = {
	/** Which wall is being approached — see the cron's thresholds.ts. */
	kind: AlertKind;
	/** Usage so far this period, pre-formatted as money (e.g. "$4.35"). */
	usedLabel: string;
	/** The allowance the plan includes, pre-formatted (e.g. "$5.40"). */
	includedLabel: string;
	/** Where usage stops given their chosen extra-spend limit, pre-formatted.
	 * Only set when extra usage is on. */
	usageCapLabel?: string;
	/** The limit they actually chose, in charge terms (e.g. "$10") — what they
	 * clicked, as opposed to the usage ceiling it produces. Only set when extra
	 * usage is on. */
	capChoiceLabel?: string;
	/** The most this period can be charged, pre-formatted (e.g. "$19"). Only
	 * set when extra usage is on. */
	maxChargeLabel?: string;
	/** When the allowance resets, already formatted for a reader. */
	periodEndLabel: string;
	/** Whether extra usage is available to switch on — false for a comped
	 * account, which has no Stripe subscription to bill against, so telling
	 * them to turn it on would be a dead end. */
	canEnableExtraUsage: boolean;
	/** Absolute URL to /you/billing. */
	billingUrl: string;
	/** Absolute URL to /you/settings (email preferences). */
	settingsUrl: string;
};

/**
 * Heads-up that this period's AI usage is running out — sent once per
 * threshold per billing period (see app/api/cron/usage-alerts).
 *
 * Transactional, so it carries **no unsubscribe link**: it's a notice about
 * the plan the recipient is paying for, arriving early enough to do something
 * about (turn extra usage on, raise their limit, or simply ease off) rather
 * than after chat has already stopped answering. Nothing here is a nudge to
 * spend — the "off" case leads with the fact that they'll be charged nothing
 * more, because for most people that is the right outcome.
 */
export function UsageAlertEmail({
	kind,
	usedLabel,
	includedLabel,
	usageCapLabel,
	capChoiceLabel,
	maxChargeLabel,
	periodEndLabel,
	canEnableExtraUsage,
	billingUrl,
	settingsUrl,
}: UsageAlertEmailProps) {
	const atCap = kind === "cap";

	return (
		<EmailLayout
			previewText={
				atCap
					? `You're close to the extra-usage limit you set (${usedLabel} used).`
					: `You've used ${usedLabel} of your ${includedLabel} of AI usage this period.`
			}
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
				{atCap ? "You're near your extra-usage limit" : "You're near this period's AI usage"}
			</Heading>

			<Text style={{ fontSize: 16, lineHeight: "1.6", color: EMAIL_COLORS.foreground, margin: "0 0 16px" }}>
				{atCap ? (
					<>
						You&rsquo;ve used {usedLabel} of AI usage this period. You chose to spend at most{" "}
						{capChoiceLabel} extra, which stops usage at {usageCapLabel} — after that, chat and
						insights pause until {periodEndLabel}. That limit is what keeps a heavy month from
						becoming a surprise bill, so this period won&rsquo;t cost more than {maxChargeLabel}.
					</>
				) : (
					<>
						You&rsquo;ve used {usedLabel} of the {includedLabel} of AI usage included in your
						plan this period. It resets on {periodEndLabel}.
					</>
				)}
			</Text>

			{!atCap && (
				<Text style={{ fontSize: 16, lineHeight: "1.6", color: EMAIL_COLORS.foreground, margin: "0 0 24px" }}>
					{usageCapLabel ? (
						<>
							Extra usage is on, so nothing will stop when the included amount runs out — it
							keeps going up to {usageCapLabel} of usage, and this period still can&rsquo;t
							cost more than {maxChargeLabel}.
						</>
					) : canEnableExtraUsage ? (
						<>
							When it runs out, chat and insights pause until the reset and you&rsquo;ll be
							charged nothing more. If you&rsquo;d rather they kept working, you can turn on
							extra usage and set your own limit for it.
						</>
					) : (
						<>
							When it runs out, chat and insights pause until the reset — nothing else
							changes, and there&rsquo;s nothing to pay.
						</>
					)}
				</Text>
			)}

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
