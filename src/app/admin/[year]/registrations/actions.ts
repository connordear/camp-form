"use server";

import { and, count, desc, eq, gt, ilike, ne, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  adminOnlyAction,
  adminPanelAction,
  getSession,
  medicalAccessAction,
} from "@/lib/auth-helpers";
import { campgroundToday } from "@/lib/campground/dates";
import { db } from "@/lib/data/db";
import {
  campers,
  camps,
  campYearPrices,
  campYears,
  registrations,
} from "@/lib/data/schema";
import { stripe } from "@/lib/stripe";
import type { AdminRegistration, AdminRegistrationDetail } from "./schema";

export interface GetRegistrationsParams {
  year: number;
  search?: string;
  status?: string;
  camp?: string;
  page?: number;
  pageSize?: number;
}

export interface StatusCounts {
  registered: number;
  refunded: number;
  /** Registered by the office with money still to collect. */
  paymentDue: number;
  /** Registered in the last 7 days. */
  newThisWeek: number;
}

/**
 * The Registrations list's status filter. It shows registered campers unless
 * asked otherwise: refunded ones are not coming, and drafts live in the
 * Drafts view.
 */
export type RegistrationStatusFilter =
  | "registered"
  | "payment-due"
  | "refunded";

export interface GetRegistrationsResult {
  registrations: AdminRegistration[];
  totalCount: number;
  totalPages: number;
  statusCounts: StatusCounts;
}

/**
 * When a registration was made. Rows from before registered_at existed fall
 * back to when the draft was created.
 */
const registeredOn =
  sql<Date>`coalesce(${registrations.registeredAt}, ${registrations.createdAt})`.mapWith(
    registrations.createdAt,
  );

// Get registrations list (accessible to admin, hcp, staff)
export const getRegistrationsForAdmin = adminPanelAction(
  async (params: GetRegistrationsParams): Promise<GetRegistrationsResult> => {
    const { year, search, status, camp, page = 1, pageSize = 10 } = params;

    // Drafts are not registrations yet; they have their own view.
    const conditions = [
      eq(registrations.campYear, year),
      ne(registrations.status, "draft"),
    ];

    if (camp && camp !== "all") {
      conditions.push(eq(registrations.campId, camp));
    }

    // Add search condition if provided
    if (search?.trim()) {
      const searchTerm = `%${search.trim()}%`;
      const matchesSearch = or(
        ilike(campers.firstName, searchTerm),
        ilike(campers.lastName, searchTerm),
        ilike(camps.name, searchTerm),
      );
      if (matchesSearch) conditions.push(matchesSearch);
    }

    // The summary counts follow the camp and search filters but not the
    // status one, so each card keeps its number whichever status is shown.
    const countsWhere = and(...conditions);

    const statusFilter =
      status === "refunded"
        ? [eq(registrations.status, "refunded")]
        : status === "payment-due"
          ? [
              eq(registrations.status, "registered"),
              gt(registrations.amountOwing, 0),
            ]
          : [eq(registrations.status, "registered")];
    const whereClause = and(...conditions, ...statusFilter);

    // Query 1: Count each status in one query
    const countResult = await db
      .select({
        status: registrations.status,
        count: count(),
        paymentDue:
          sql<number>`count(*) filter (where ${registrations.amountOwing} > 0)`.mapWith(
            Number,
          ),
        newThisWeek:
          sql<number>`count(*) filter (where ${registeredOn} >= now() - interval '7 days')`.mapWith(
            Number,
          ),
      })
      .from(registrations)
      .innerJoin(campers, eq(registrations.camperId, campers.id))
      .innerJoin(
        campYears,
        and(
          eq(registrations.campId, campYears.campId),
          eq(registrations.campYear, campYears.year),
        ),
      )
      .innerJoin(camps, eq(campYears.campId, camps.id))
      .where(countsWhere)
      .groupBy(registrations.status);

    const statusCounts: StatusCounts = {
      registered: 0,
      refunded: 0,
      paymentDue: 0,
      newThisWeek: 0,
    };
    for (const row of countResult) {
      if (row.status === "registered") {
        statusCounts.registered = row.count;
        statusCounts.paymentDue = row.paymentDue;
        statusCounts.newThisWeek = row.newThisWeek;
      } else if (row.status === "refunded") statusCounts.refunded = row.count;
    }

    // How many rows the chosen status filter has, for paging.
    const totalCount =
      status === "refunded"
        ? statusCounts.refunded
        : status === "payment-due"
          ? statusCounts.paymentDue
          : statusCounts.registered;
    const totalPages = Math.ceil(totalCount / pageSize);

    // Query 2: Get paginated registrations with flat select
    const flatResults = await db
      .select({
        id: registrations.id,
        campId: registrations.campId,
        campYear: registrations.campYear,
        priceId: registrations.priceId,
        camperId: registrations.camperId,
        numDays: registrations.numDays,
        pricePaid: registrations.pricePaid,
        status: registrations.status,
        stripePaymentIntentId: registrations.stripePaymentIntentId,
        stripeSessionId: registrations.stripeSessionId,
        paidOffline: registrations.paidOffline,
        amountOwing: registrations.amountOwing,
        adminNotes: registrations.adminNotes,
        refundAmount: registrations.refundAmount,
        createdAt: registrations.createdAt,
        updatedAt: registrations.updatedAt,
        registeredAt: registeredOn,
        camperId_col: campers.id,
        camperFirstName: campers.firstName,
        camperLastName: campers.lastName,
        camperUserId: campers.userId,
        campYearYear: campYears.year,
        campYearCampId: campYears.campId,
        campId_col: camps.id,
        campName: camps.name,
        priceId_col: campYearPrices.id,
        priceName: campYearPrices.name,
        pricePrice: campYearPrices.price,
      })
      .from(registrations)
      .innerJoin(campers, eq(registrations.camperId, campers.id))
      .innerJoin(
        campYears,
        and(
          eq(registrations.campId, campYears.campId),
          eq(registrations.campYear, campYears.year),
        ),
      )
      .innerJoin(camps, eq(campYears.campId, camps.id))
      .innerJoin(
        campYearPrices,
        and(
          eq(registrations.priceId, campYearPrices.id),
          eq(registrations.campId, campYearPrices.campId),
          eq(registrations.campYear, campYearPrices.year),
        ),
      )
      .where(whereClause)
      .orderBy(desc(registeredOn))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    // Transform flat results to nested structure
    const paginatedData = flatResults.map((row) => ({
      id: row.id,
      campId: row.campId,
      priceId: row.priceId,
      camperId: row.camperId,
      numDays: row.numDays,
      pricePaid: row.pricePaid,
      status: row.status,
      stripePaymentIntentId: row.stripePaymentIntentId,
      stripeSessionId: row.stripeSessionId,
      paidOffline: row.paidOffline,
      amountOwing: row.amountOwing,
      adminNotes: row.adminNotes,
      refundAmount: row.refundAmount,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      registeredAt: row.registeredAt,
      camper: {
        id: row.camperId_col,
        firstName: row.camperFirstName,
        lastName: row.camperLastName,
        userId: row.camperUserId,
      },
      campYear: {
        year: row.campYearYear,
        campId: row.campYearCampId,
        camp: {
          id: row.campId_col,
          name: row.campName,
        },
      },
      price: {
        id: row.priceId_col,
        name: row.priceName,
        price: row.pricePrice,
      },
    }));

    return {
      registrations: paginatedData as AdminRegistration[],
      totalCount,
      totalPages,
      statusCounts,
    };
  },
);

export const getAvailableCamps = adminPanelAction(
  async (year: number): Promise<{ id: string; name: string }[]> => {
    const campsData = await db.query.campYears.findMany({
      where: eq(campYears.year, year),
      with: {
        camp: {
          columns: {
            id: true,
            name: true,
          },
        },
      },
    });

    const uniqueCamps = campsData
      .map((cy) => cy.camp)
      .filter(
        (camp, index, self) =>
          index === self.findIndex((c) => c.id === camp.id),
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    return uniqueCamps;
  },
);

// Get full registration details (accessible to admin, hcp, staff)
// Returns registration with full camper info, address, emergency contacts, and registration details
export const getRegistrationDetail = adminPanelAction(
  async (registrationId: string): Promise<AdminRegistrationDetail | null> => {
    const registration = await db.query.registrations.findFirst({
      where: eq(registrations.id, registrationId),
      with: {
        camper: {
          with: {
            address: true,
          },
        },
        campYear: {
          with: {
            camp: true,
          },
        },
        price: true,
        details: true,
      },
    });

    if (!registration) {
      return null;
    }

    // Get emergency contacts separately
    const camperWithContacts = await db.query.campers.findFirst({
      where: eq(campers.id, registration.camperId),
      with: {
        emergencyContacts: {
          with: {
            emergencyContact: true,
          },
          orderBy: (contacts, { asc }) => [asc(contacts.priority)],
        },
      },
    });

    // Transform to AdminRegistrationDetail
    const detail: AdminRegistrationDetail = {
      ...registration,
      camper: {
        id: registration.camper.id,
        firstName: registration.camper.firstName,
        lastName: registration.camper.lastName,
        userId: registration.camper.userId,
        dateOfBirth: registration.camper.dateOfBirth,
        gender: registration.camper.gender,
        shirtSize: registration.camper.shirtSize,
        swimmingLevel: registration.camper.swimmingLevel,
        hasBeenToCamp: registration.camper.hasBeenToCamp,
        arePhotosAllowed: registration.camper.arePhotosAllowed,
        dietaryRestrictions: registration.camper.dietaryRestrictions,
        address: registration.camper.address,
      },
      emergencyContacts:
        camperWithContacts?.emergencyContacts.map((ec) => ({
          priority: ec.priority,
          emergencyContact: {
            id: ec.emergencyContact.id,
            name: ec.emergencyContact.name,
            phone: ec.emergencyContact.phone,
            email: ec.emergencyContact.email,
            relationship: ec.emergencyContact.relationship,
            relationshipOther: ec.emergencyContact.relationshipOther,
          },
        })) ?? [],
      details: registration.details ?? undefined,
    };

    return detail;
  },
);

// Get medical info for a registration (admin and hcp only)
export const getRegistrationMedicalInfo = medicalAccessAction(
  async (registrationId: string) => {
    const registration = await db.query.registrations.findFirst({
      where: eq(registrations.id, registrationId),
      with: {
        camper: {
          with: {
            medicalInfo: true,
          },
        },
      },
    });

    if (!registration?.camper.medicalInfo) {
      return null;
    }

    return {
      healthCareNumber: registration.camper.medicalInfo.healthCareNumber,
      familyDoctor: registration.camper.medicalInfo.familyDoctor,
      doctorPhone: registration.camper.medicalInfo.doctorPhone,
      height: registration.camper.medicalInfo.height,
      weight: registration.camper.medicalInfo.weight,
      hasAllergies: registration.camper.medicalInfo.hasAllergies,
      allergiesDetails: registration.camper.medicalInfo.allergiesDetails,
      usesEpiPen: registration.camper.medicalInfo.usesEpiPen,
      hasMedicationsAtCamp:
        registration.camper.medicalInfo.hasMedicationsAtCamp,
      medicationsAtCampDetails:
        registration.camper.medicalInfo.medicationsAtCampDetails,
      hasMedicationsNotAtCamp:
        registration.camper.medicalInfo.hasMedicationsNotAtCamp,
      medicationsNotAtCampDetails:
        registration.camper.medicalInfo.medicationsNotAtCampDetails,
      otcPermissions: registration.camper.medicalInfo.otcPermissions,
      hasMedicalConditions:
        registration.camper.medicalInfo.hasMedicalConditions,
      medicalConditionsDetails:
        registration.camper.medicalInfo.medicalConditionsDetails,
      additionalInfo: registration.camper.medicalInfo.additionalInfo,
    };
  },
);

export const refundRegistration = adminOnlyAction(
  async (params: { registrationId: string; reason: string }) => {
    const { registrationId, reason } = params;

    const registration = await db.query.registrations.findFirst({
      where: eq(registrations.id, registrationId),
    });

    if (!registration) {
      throw new Error("Registration not found");
    }

    if (registration.status !== "registered") {
      throw new Error("Registration is not in registered status");
    }

    if (!registration.stripePaymentIntentId) {
      throw new Error(
        registration.paidOffline
          ? "This registration was paid offline. Use Mark refunded instead."
          : "Registration has no payment intent ID",
      );
    }

    const piId = registration.stripePaymentIntentId;

    const siblingRegistrations = await db
      .select()
      .from(registrations)
      .where(
        and(
          eq(registrations.stripePaymentIntentId, piId),
          ne(registrations.status, "refunded"),
        ),
      );

    const hasOtherActive = siblingRegistrations.some(
      (r) => r.id !== registrationId,
    );

    const refund = await stripe.refunds.create(
      hasOtherActive
        ? {
            payment_intent: piId,
            amount: registration.pricePaid ?? undefined,
          }
        : {
            payment_intent: piId,
          },
    );

    await db
      .update(registrations)
      .set({
        status: "refunded",
        refundedAt: new Date(),
        refundAmount: refund.amount,
        refundReason: reason,
        stripeRefundId: refund.id,
        updatedAt: new Date(),
      })
      .where(eq(registrations.id, registrationId));

    revalidatePath("/admin");

    return { success: true, refundId: refund.id };
  },
);

/** A dated line for a registration's admin notes. */
function noteLine(text: string, by: string | undefined): string {
  return `${campgroundToday()}${by ? ` (${by})` : ""}: ${text}`;
}

function appendNote(existing: string | null, line: string): string {
  return existing?.trim() ? `${existing.trim()}\n${line}` : line;
}

function assertCents(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a positive amount.`);
  }
}

// Office notes on a registration, e.g. "pays in person at drop-off".
export const updateRegistrationNotes = adminPanelAction(
  async (params: { registrationId: string; adminNotes: string }) => {
    await db
      .update(registrations)
      .set({
        adminNotes: params.adminNotes.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(registrations.id, params.registrationId));
    revalidatePath("/admin");
    return { success: true };
  },
);

// Money collected by the office (e-transfer, cash, cheque) toward what a
// registration still owes.
export const recordOfflinePayment = adminOnlyAction(
  async (params: {
    registrationId: string;
    amount: number;
    method: string;
  }) => {
    const { registrationId, amount, method } = params;
    assertCents(amount, "Amount");
    if (amount === 0) throw new Error("Enter the amount received.");

    const session = await getSession();
    const registration = await db.query.registrations.findFirst({
      where: eq(registrations.id, registrationId),
    });
    if (registration?.status !== "registered") {
      throw new Error("Only a registered camper can have a payment recorded.");
    }

    const owing = Math.max((registration.amountOwing ?? 0) - amount, 0);
    await db
      .update(registrations)
      .set({
        pricePaid: (registration.pricePaid ?? 0) + amount,
        amountOwing: owing,
        paidOffline: true,
        adminNotes: appendNote(
          registration.adminNotes,
          noteLine(
            `Received $${(amount / 100).toFixed(2)}${method.trim() ? ` by ${method.trim()}` : ""}.`,
            session?.user.name,
          ),
        ),
        updatedAt: new Date(),
      })
      .where(eq(registrations.id, registrationId));

    revalidatePath("/admin");
    return { success: true, amountOwing: owing };
  },
);

// Refund for a registration paid offline: nothing goes through Stripe, the
// office returns the money itself and records it here.
export const markRefundedOffline = adminOnlyAction(
  async (params: {
    registrationId: string;
    amount: number;
    reason: string;
  }) => {
    const { registrationId, amount, reason } = params;
    assertCents(amount, "Refund amount");

    const registration = await db.query.registrations.findFirst({
      where: eq(registrations.id, registrationId),
    });
    if (registration?.status !== "registered") {
      throw new Error("Registration is not in registered status");
    }
    if (!registration.paidOffline || registration.stripePaymentIntentId) {
      throw new Error("This registration was paid through Stripe.");
    }

    await db
      .update(registrations)
      .set({
        status: "refunded",
        refundedAt: new Date(),
        refundAmount: amount,
        refundReason: reason,
        amountOwing: null,
        updatedAt: new Date(),
      })
      .where(eq(registrations.id, registrationId));

    revalidatePath("/admin");
    return { success: true };
  },
);
