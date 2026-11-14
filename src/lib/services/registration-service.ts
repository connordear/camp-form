// Registration queries for the family-facing pages.
import { type AnyColumn, and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/data/db";
import {
  campers,
  camps,
  campYears,
  registrations,
  user,
} from "@/lib/data/schema";

/**
 * The user's campers with their registrations for one camp year. With no
 * year (no camps coming up) the campers come back with no registrations.
 */
export async function getRegistrationsForUser(
  userId: string,
  year: number | null,
) {
  return await db.query.user.findFirst({
    where: eq(user.id, userId),
    with: {
      campers: {
        orderBy: (t: { createdAt: AnyColumn }) => asc(t.createdAt),
        with: {
          registrations: {
            where:
              year === null ? sql`false` : eq(registrations.campYear, year),
          },
        },
      },
    },
  });
}

/** The family's registrations for one camp year, with what Camp Info shows. */
export async function getRegistrationDetailsForUser(
  userId: string,
  year: number,
) {
  return await db.query.user.findFirst({
    where: eq(user.id, userId),
    with: {
      campers: {
        orderBy: (t: { createdAt: AnyColumn }) => asc(t.createdAt),
        with: {
          registrations: {
            where: eq(registrations.campYear, year),
            with: {
              camper: true,
              details: true,
              campYear: {
                with: {
                  camp: true,
                },
              },
            },
          },
        },
      },
    },
  });
}

/**
 * Campers with a paid or refunded registration in any year. Their records
 * back a payment, so the family cannot delete them.
 */
export async function getCamperIdsWithHistory(
  userId: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ id: campers.id })
    .from(campers)
    .innerJoin(registrations, eq(registrations.camperId, campers.id))
    .where(
      and(
        eq(campers.userId, userId),
        inArray(registrations.status, ["registered", "refunded"]),
      ),
    );
  return rows.map((r) => r.id);
}

export type RegistrationHistoryItem = {
  id: string;
  year: number;
  status: "registered" | "refunded";
  camperId: string;
  camperName: string;
  campName: string;
  startDate: string;
  endDate: string;
  numDays: number | null;
  pricePaid: number | null;
  refundAmount: number | null;
};

/** Every paid or refunded registration the family has, in any year. */
export async function getRegistrationHistoryForUser(
  userId: string,
): Promise<RegistrationHistoryItem[]> {
  const rows = await db
    .select({
      id: registrations.id,
      year: registrations.campYear,
      status: registrations.status,
      camperId: campers.id,
      firstName: campers.firstName,
      lastName: campers.lastName,
      campName: camps.name,
      startDate: campYears.startDate,
      endDate: campYears.endDate,
      numDays: registrations.numDays,
      pricePaid: registrations.pricePaid,
      refundAmount: registrations.refundAmount,
    })
    .from(registrations)
    .innerJoin(campers, eq(campers.id, registrations.camperId))
    .innerJoin(
      campYears,
      and(
        eq(campYears.campId, registrations.campId),
        eq(campYears.year, registrations.campYear),
      ),
    )
    .innerJoin(camps, eq(camps.id, registrations.campId))
    .where(
      and(
        eq(campers.userId, userId),
        inArray(registrations.status, ["registered", "refunded"]),
      ),
    )
    .orderBy(asc(campYears.startDate), asc(campers.createdAt));

  return rows.map(({ firstName, lastName, status, ...row }) => ({
    ...row,
    status: status as RegistrationHistoryItem["status"],
    camperName: `${firstName} ${lastName}`.trim() || "Unnamed camper",
  }));
}

/**
 * Gets all registrations for a user for a specific year with all related data
 * needed to determine completeness status.
 * Includes: camper info, address, registration details, medical info, emergency contacts
 */
export async function getRegistrationsForCheckoutPage(
  userId: string,
  year: number,
) {
  return await db.query.user.findFirst({
    where: eq(user.id, userId),
    with: {
      campers: {
        orderBy: (t: { createdAt: AnyColumn }) => asc(t.createdAt),
        with: {
          address: true,
          medicalInfo: true,
          emergencyContacts: true, // This is the junction table (camperEmergencyContacts)
          registrations: {
            where: eq(registrations.campYear, year),
            with: {
              details: true,
              campYear: {
                with: {
                  camp: true,
                },
              },
              price: true,
            },
          },
        },
      },
    },
  });
}

/**
 * Gets specific registrations by IDs for checkout payment.
 * Only returns draft registrations that belong to the user.
 */
export async function getRegistrationsByIds(
  userId: string,
  registrationIds: string[],
) {
  return await db.query.user.findFirst({
    where: eq(user.id, userId),
    with: {
      campers: {
        orderBy: (t: { createdAt: AnyColumn }) => asc(t.createdAt),
        with: {
          registrations: {
            where: and(
              eq(registrations.status, "draft"),
              inArray(registrations.id, registrationIds),
            ),
            with: {
              campYear: {
                with: {
                  camp: true,
                },
              },
              price: true,
              details: true,
            },
          },
        },
      },
    },
  });
}
