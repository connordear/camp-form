import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type Stripe from "stripe";
import { db } from "@/lib/data/db";
import { registrations } from "@/lib/data/schema";
import { requireEnv } from "@/lib/env";
import { completeBookingCheckout } from "@/lib/services/booking-checkout";
import {
  CAMPSITE_BOOKING_KIND,
  expireBookingFromSession,
} from "@/lib/services/booking-service";
import { stripe } from "@/lib/stripe";

function isCampsiteBookingSession(session: Stripe.Checkout.Session): boolean {
  return session.metadata?.kind === CAMPSITE_BOOKING_KIND;
}

export async function POST(req: Request) {
  const body = await req.text();
  const signature = (await headers()).get("Stripe-Signature") as string;

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      requireEnv("STRIPE_WEBHOOK_SECRET"),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(`Webhook Error: ${message}`, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (isCampsiteBookingSession(session)) {
        await completeBookingCheckout(session);
        revalidatePath("/campground");
      } else {
        await handleRegistrationCheckoutCompleted(session);
      }
      break;
    }

    case "checkout.session.expired": {
      const session = event.data.object;
      if (isCampsiteBookingSession(session)) {
        await expireBookingFromSession(session);
        revalidatePath("/campground");
      }
      // Registration checkouts: nothing to do.
      break;
    }

    case "charge.refunded": {
      // Campsite booking refunds are recorded by cancelBooking directly.
      await handleRegistrationChargeRefunded(event.data.object);
      break;
    }
  }

  revalidatePath("/summer-camp");

  return new Response(null, { status: 200 });
}

async function handleRegistrationCheckoutCompleted(
  session: Stripe.Checkout.Session,
) {
  // 1. Retrieve the full session with Line Items expanded
  // We need 'line_items.data.price.product' to get the metadata we saved
  const expandedSession = await stripe.checkout.sessions.retrieve(session.id, {
    expand: ["line_items.data.price.product"],
  });

  const lineItems = expandedSession.line_items?.data || [];

  // 2. Loop through each item and update its specific Registration ID
  await db.transaction(async (tx) => {
    for (const item of lineItems) {
      // Retrieve the metadata from the 'Product' object Stripe created
      // 'product' is expanded here, but its type is still string | Product | DeletedProduct
      const product = item.price?.product;
      const registrationId =
        typeof product === "object" && "metadata" in product
          ? product.metadata.registrationId
          : undefined;
      if (typeof registrationId !== "string") {
        console.error(`Invalid registrationId sent: ${registrationId}`);
        continue;
      }

      if (!registrationId) {
        console.error(`No registration ID found for item ${item.id}`);
        continue;
      }

      // 3. Update the DB
      // item.amount_total is the FINAL price (Base - Coupon Discount)
      // Stripe has already done the math for us!
      const paymentIntentId = session.payment_intent as string;
      const [paid] = await tx
        .update(registrations)
        .set({
          status: "registered",
          registeredAt: new Date(),
          pricePaid: item.amount_total, // e.g. 9000 ($90.00) if 10% off
          stripePaymentIntentId: paymentIntentId,
          stripeSessionId: session.id,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(registrations.id, registrationId),
            eq(registrations.status, "draft"),
          ),
        )
        .returning({ id: registrations.id });
      if (paid) continue;

      // Already registered: by this same session (a retried webhook), or by
      // the office while the family still had a checkout open. Keep the
      // office's record and leave the office a note to refund one payment.
      // The payment intent is not attached: refunding the duplicate would
      // then mark the whole registration refunded.
      const [existing] = await tx
        .select({
          stripeSessionId: registrations.stripeSessionId,
          adminNotes: registrations.adminNotes,
        })
        .from(registrations)
        .where(eq(registrations.id, registrationId));
      if (
        !existing ||
        existing.stripeSessionId === session.id ||
        existing.adminNotes?.includes(paymentIntentId)
      ) {
        continue;
      }
      const note = `Also paid $${(item.amount_total / 100).toFixed(2)} online (${paymentIntentId}) after it was registered: refund one of the payments.`;
      console.error(`Registration ${registrationId}: ${note}`);
      await tx
        .update(registrations)
        .set({
          adminNotes: existing.adminNotes
            ? `${existing.adminNotes}\n${note}`
            : note,
          updatedAt: new Date(),
        })
        .where(eq(registrations.id, registrationId));
    }
  });
}

async function handleRegistrationChargeRefunded(charge: Stripe.Charge) {
  const paymentIntentId = charge.payment_intent as string;

  if (!paymentIntentId) {
    console.error("No payment intent ID on charge.refunded event");
    return;
  }

  const isFullyRefunded = charge.amount_refunded >= charge.amount;
  if (!isFullyRefunded) {
    return;
  }

  const activeRegistrations = await db
    .select()
    .from(registrations)
    .where(
      and(
        eq(registrations.stripePaymentIntentId, paymentIntentId),
        eq(registrations.status, "registered"),
      ),
    );

  if (activeRegistrations.length === 0) {
    return;
  }

  await db.transaction(async (tx) => {
    const chargeRefunds = charge.refunds;
    const firstRefund = chargeRefunds?.data?.[0];

    for (const reg of activeRegistrations) {
      if (reg.stripeRefundId) continue;

      await tx
        .update(registrations)
        .set({
          status: "refunded",
          refundedAt: new Date(),
          refundAmount: firstRefund?.amount ?? null,
          refundReason: firstRefund?.reason ?? null,
          stripeRefundId: firstRefund?.id ?? null,
          updatedAt: new Date(),
        })
        .where(eq(registrations.id, reg.id));
    }
  });

  revalidatePath("/admin");
}
