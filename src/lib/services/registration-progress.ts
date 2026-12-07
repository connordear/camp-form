import { isSignupClosed } from "@/lib/camp-signup";
import {
  type CheckoutStatus,
  getCheckoutStatus,
  getRegistrationCompleteness,
  type IncompleteStep,
} from "@/lib/registration-completeness";
import { formatDateRangeWithYear } from "@/lib/utils";
import { getRegistrationsForCheckoutPage } from "./registration-service";

/**
 * Individual registration data for display.
 */
export type CheckoutRegistration = {
  id: string;
  camperId: string;
  campName: string;
  campDates: string;
  price: number; // in cents
  numDays: number | null;
  status: CheckoutStatus;
  incompleteSteps?: IncompleteStep[];
};

/**
 * Camper with their registrations grouped together.
 */
export type CheckoutCamper = {
  id: string;
  name: string;
  registrations: CheckoutRegistration[];
};

/**
 * One family's registrations for a year, grouped by camper, each with its
 * checkout status and the steps it still needs. Checkout, the hub and the
 * side navigation all read this.
 */
export async function getCheckoutCampers(
  userId: string,
  year: number,
): Promise<CheckoutCamper[]> {
  const user = await getRegistrationsForCheckoutPage(userId, year);

  if (!user) {
    return [];
  }

  const checkoutCampers: CheckoutCamper[] = [];

  for (const camper of user.campers) {
    // Skip campers with no registrations for this year
    if (camper.registrations.length === 0) {
      continue;
    }

    const camperRegistrations: CheckoutRegistration[] = [];

    for (const registration of camper.registrations) {
      // Note: registration.campYear is the relation object (due to `with`),
      // so we get the year integer from registration.campYear.year
      const completeness = getRegistrationCompleteness({
        registration: {
          id: registration.id,
          campId: registration.campId,
          campYear: registration.campYear.year,
          status: registration.status,
        },
        camper: {
          id: camper.id,
          firstName: camper.firstName,
          lastName: camper.lastName,
          dateOfBirth: camper.dateOfBirth,
          addressId: camper.addressId,
          gender: camper.gender,
          shirtSize: camper.shirtSize,
          swimmingLevel: camper.swimmingLevel,
        },
        medicalInfo: camper.medicalInfo ?? null,
        emergencyContacts: camper.emergencyContacts ?? [],
        registrationDetails: registration.details ?? null,
      });

      const status = getCheckoutStatus(
        registration.status,
        completeness,
        isSignupClosed(registration.campYear.startDate),
      );

      const campYear = registration.campYear;
      const price =
        registration.numDays && registration.price.isDayPrice
          ? registration.price.price * registration.numDays
          : registration.price.price;

      camperRegistrations.push({
        id: registration.id,
        camperId: camper.id,
        campName: campYear.camp.name,
        campDates: formatDateRangeWithYear(
          campYear.startDate,
          campYear.endDate,
        ),
        price,
        numDays: registration.numDays,
        status,
        // A closed draft keeps its missing steps: the family can still finish
        // the forms before calling the office.
        incompleteSteps:
          status === "incomplete" || status === "closed"
            ? completeness.incompleteSteps
            : undefined,
      });
    }

    checkoutCampers.push({
      id: camper.id,
      name: `${camper.firstName} ${camper.lastName}`.trim() || "Unnamed Camper",
      registrations: camperRegistrations,
    });
  }

  return checkoutCampers;
}
