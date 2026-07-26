import { NextResponse } from "next/server";
import { Prisma, prisma } from "@repo/db";
import { getStripe } from "@repo/billing";

/**
 * Receives Stripe's meter-validation events.
 *
 * `stripe.billing.meterEvents.create()` returning 200 only means "accepted
 * for validation" — Stripe validates asynchronously and reports failures
 * here. Without this endpoint, a broken meter (wrong customer mapping, a
 * renamed meter, a malformed value) silently discards every event while our
 * `LlmUsage` rows are marked `reportedToStripeAt`, so the sweep doesn't see
 * them either. Revenue would vanish with no signal anywhere in the system.
 *
 * These are **thin events** (v2), which means a separate event destination
 * with its own signing secret — hence `STRIPE_METER_WEBHOOK_SECRET` rather
 * than the `STRIPE_WEBHOOK_SECRET` used by the subscription webhook. Create
 * the destination in Workbench with payload style "thin", subscribed to
 * `v1.billing.meter.error_report_triggered` and `v1.billing.meter.no_meter_found`.
 *
 * The job here is purely to make failure loud: nothing can be auto-repaired,
 * because Stripe has already rejected the underlying usage.
 */
export async function POST(request: Request) {
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");

  const secret = process.env.STRIPE_METER_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[stripe-meter-errors] STRIPE_METER_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "not_configured" }, { status: 500 });
  }
  if (!signature) {
    return NextResponse.json({ error: "missing_signature" }, { status: 400 });
  }

  const stripe = getStripe();
  let notification: ReturnType<typeof stripe.parseEventNotification>;
  try {
    notification = stripe.parseEventNotification(payload, signature, secret);
  } catch (err) {
    console.error("[stripe-meter-errors] signature verification failed", err);
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  // Dedupe on the same ledger the subscription webhook uses, so a redelivery
  // doesn't re-log the same alert. There's no follow-up work to retry here,
  // so a claimed row is completed in the same breath.
  try {
    await prisma.stripeWebhookEvent.create({
      data: {
        id: notification.id,
        type: notification.type,
        attempts: 1,
        completedAt: new Date(),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ received: true, duplicate: true });
    }
    throw err;
  }

  if (notification.type === "v1.billing.meter.error_report_triggered") {
    // The notification is deliberately thin; the error breakdown only exists
    // on the full event.
    try {
      const event = await notification.fetchEvent();
      const { reason, validation_start, validation_end } = event.data;
      const breakdown = reason.error_types
        .map((type) => `${type.code} x${type.error_count}`)
        .join(", ");
      const samples = reason.error_types
        .flatMap((type) => type.sample_errors.map((sample) => sample.error_message))
        .slice(0, 3);

      console.error(
        `[stripe-meter-errors] Stripe REJECTED ${reason.error_count} meter event(s) between ${validation_start} and ${validation_end} — usage in this window is NOT billed. Breakdown: ${breakdown}. Samples: ${samples.join(" | ")}`,
      );
    } catch (err) {
      // Even without the detail, the fact that errors happened is the alert.
      console.error(
        `[stripe-meter-errors] Stripe reported meter validation errors (${notification.id}) but fetching the detail failed`,
        err,
      );
    }
  } else if (notification.type === "v1.billing.meter.no_meter_found") {
    console.error(
      `[stripe-meter-errors] Stripe received usage for a meter that does not exist (${notification.id}) — check METER_EVENT_NAME in packages/billing/src/plans.ts matches the meter on this Stripe account. ALL usage is being discarded.`,
    );
  } else {
    console.warn(`[stripe-meter-errors] unhandled thin event ${notification.type}`);
  }

  return NextResponse.json({ received: true });
}
