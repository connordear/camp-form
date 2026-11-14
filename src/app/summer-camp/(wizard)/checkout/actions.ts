"use server";

import { requireAuth } from "@/lib/auth-helpers";
import {
  type DiscountEvaluationResult,
  evaluateDiscounts,
  type RegistrationForDiscount,
} from "@/lib/services/discount-service";
import {
  type CheckoutCamper,
  getCheckoutCampers,
} from "@/lib/services/registration-progress";

export type {
  CheckoutCamper,
  CheckoutRegistration,
} from "@/lib/services/registration-progress";

/**
 * Server action to fetch all checkout data for the current user.
 * Returns campers with their registrations grouped together.
 */
export async function getCheckoutData(year: number): Promise<CheckoutCamper[]> {
  const session = await requireAuth();
  return getCheckoutCampers(session.user.id, year);
}

/**
 * Evaluates which discounts apply to a set of selected registrations.
 * This is called dynamically as the user selects/deselects registrations.
 */
export async function evaluateCheckoutDiscounts(
  registrations: Array<{
    id: string;
    camperId: string;
    price: number;
    numDays: number | null;
  }>,
): Promise<DiscountEvaluationResult> {
  await requireAuth();

  // Convert to format expected by discount service
  // Note: r.price is already the total (unitPrice * numDays for day prices),
  // so we always use quantity: 1 to avoid double-counting
  const registrationsForDiscount: RegistrationForDiscount[] = registrations.map(
    (r) => ({
      camperId: r.camperId,
      price: r.price,
      quantity: 1,
    }),
  );

  return evaluateDiscounts(registrationsForDiscount, true);
}
