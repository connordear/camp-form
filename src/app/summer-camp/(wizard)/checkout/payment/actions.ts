"use server";
import type Stripe from "stripe";
import { siteConfig } from "@/config/site";
import { requireAuth } from "@/lib/auth-helpers";
import { requireEnv } from "@/lib/env";
import { getRedeemableCouponId } from "@/lib/services/discount-coupon-service";
import {
  evaluateDiscounts,
  type RegistrationForDiscount,
} from "@/lib/services/discount-service";
import { getUpcomingCampYear } from "@/lib/services/home-service";
import { getCheckoutCampers } from "@/lib/services/registration-progress";
import { getRegistrationsByIds } from "@/lib/services/registration-service";
import { stripe } from "@/lib/stripe";
import { getBaseUrl } from "@/lib/utils";

export async function fetchClientSecret(
  registrationIds?: string[],
  appliedDiscountIds: string[] = [],
) {
  const session = await requireAuth();
  const userId = session.user.id;

  if (!registrationIds?.length) {
    throw new Error("Please specify the registrations you wish to pay for");
  }

  // Only registrations with every step done can be paid for. The checkout
  // page only offers those, but the ids arrive in the URL.
  const year = await getUpcomingCampYear();
  const ready = new Set(
    year === null
      ? []
      : (await getCheckoutCampers(userId, year)).flatMap((c) =>
          c.registrations.filter((r) => r.status === "ready").map((r) => r.id),
        ),
  );
  if (registrationIds.some((id) => !ready.has(id))) {
    return null; // The page sends them back to checkout.
  }

  const user = await getRegistrationsByIds(userId, registrationIds);

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  const forDiscount: RegistrationForDiscount[] = [];

  if (!user) {
    throw new Error("No user.");
  }

  user.campers.forEach((camper: (typeof user.campers)[number]) => {
    camper.registrations.forEach(
      (reg: (typeof camper.registrations)[number]) => {
        const quantity = reg.numDays && reg.price.isDayPrice ? reg.numDays : 1;
        forDiscount.push({
          camperId: camper.id,
          price: reg.price.price,
          quantity,
        });
        lineItems.push({
          price_data: {
            currency: "cad",
            unit_amount: reg.price.price,
            product_data: {
              name: `${camper.firstName} ${camper.lastName} - ${reg.campYear?.camp.name} - ${reg.price.name}`,
              metadata: {
                userId: user.id,
                registrationId: reg.id,
                camperName: `${camper.firstName} ${camper.lastName}`,
                camp: `${reg.campYear.year} ${reg.campYear.camp.name}`,
              },
            },
          },
          quantity,
          tax_rates: [requireEnv("TAX_RATE")],
        });
      },
    );
  });

  if (!lineItems.length) {
    return null;
  }

  // The discount ids arrive in the URL. Apply only those the checkout page
  // would have shown for these registrations: active, auto-apply, and
  // eligible (deadline not passed, enough campers for a sibling discount).
  const requested = new Set(appliedDiscountIds);
  const { applicableDiscounts } = await evaluateDiscounts(forDiscount, true);
  const discounts = applicableDiscounts
    .map((a) => a.discount)
    .filter((d) => requested.has(d.id));
  const coupons = await Promise.all(
    discounts.map((discount) => getRedeemableCouponId(discount)),
  );
  const stripeDiscounts: Stripe.Checkout.SessionCreateParams.Discount[] =
    coupons.filter((c) => c !== null).map((coupon) => ({ coupon }));

  const stripeSession = await stripe.checkout.sessions.create({
    ui_mode: "embedded_page",
    line_items: lineItems,
    mode: "payment",
    return_url: `${getBaseUrl()}/summer-camp/checkout/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    billing_address_collection: "required",
    ...(stripeDiscounts.length > 0 && { discounts: stripeDiscounts }),
    ...(!discounts?.length && { allow_promotion_codes: true }),
    branding_settings: {
      display_name: siteConfig.name,
      font_family: "roboto",
      border_style: "rounded",
    },
  });

  return stripeSession.client_secret ?? "";
}
