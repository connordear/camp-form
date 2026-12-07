// Draft registrations for the admin Drafts view: who started signing up,
// how far they got, and whether they can still finish online.
import { and, eq, inArray, lt } from "drizzle-orm";
import { campgroundToday } from "@/lib/campground/dates";
import { db } from "@/lib/data/db";
import { campYears, registrations } from "@/lib/data/schema";
import {
  type DraftState,
  draftProgress,
  draftState,
} from "@/lib/draft-progress";
import {
  getRegistrationCompleteness,
  type IncompleteStep,
} from "@/lib/registration-completeness";

export type AdminDraft = {
  id: string;
  camperName: string;
  campId: string;
  campName: string;
  startDate: string;
  endDate: string;
  priceName: string;
  /** What the family would pay online, in cents (day prices × days). */
  price: number;
  parentName: string;
  parentEmail: string;
  state: DraftState;
  stepsDone: number;
  stepsTotal: number;
  nextStep: string;
  incompleteSteps: IncompleteStep[];
  updatedAt: Date;
};

/** Every draft for one camp year, most recently touched first. */
export async function getDraftsForYear(year: number): Promise<AdminDraft[]> {
  const today = campgroundToday();
  const rows = await db.query.registrations.findMany({
    where: and(
      eq(registrations.campYear, year),
      eq(registrations.status, "draft"),
    ),
    orderBy: (r, { desc }) => [desc(r.updatedAt)],
    with: {
      camper: {
        with: {
          user: { columns: { name: true, email: true } },
          medicalInfo: true,
          emergencyContacts: true,
        },
      },
      campYear: { with: { camp: { columns: { name: true } } } },
      price: true,
      details: true,
    },
  });

  return rows.map((row) => {
    const { camper, campYear, price } = row;
    const { incompleteSteps } = getRegistrationCompleteness({
      registration: {
        id: row.id,
        campId: row.campId,
        // With the relation loaded, row.campYear is the camp year object.
        campYear: campYear.year,
        status: row.status,
      },
      camper,
      medicalInfo: camper.medicalInfo ?? null,
      emergencyContacts: camper.emergencyContacts ?? [],
      registrationDetails: row.details ?? null,
    });
    return {
      id: row.id,
      camperName:
        `${camper.firstName} ${camper.lastName}`.trim() || "Unnamed camper",
      campId: row.campId,
      campName: campYear.camp.name,
      startDate: campYear.startDate,
      endDate: campYear.endDate,
      priceName: price.name,
      price:
        row.numDays && price.isDayPrice
          ? price.price * row.numDays
          : price.price,
      parentName: camper.user.name,
      parentEmail: camper.user.email,
      state: draftState(campYear, today),
      ...draftProgress(incompleteSteps),
      incompleteSteps,
      updatedAt: row.updatedAt,
    };
  });
}

/**
 * Deletes the year's drafts for camps that have already ended. Families
 * can't see or pay for them any more, so they are only clutter. Returns how
 * many went.
 */
export async function deleteEndedDraftsForYear(year: number): Promise<number> {
  const endedCamps = db
    .select({ campId: campYears.campId })
    .from(campYears)
    .where(
      and(eq(campYears.year, year), lt(campYears.endDate, campgroundToday())),
    );
  const deleted = await db
    .delete(registrations)
    .where(
      and(
        eq(registrations.campYear, year),
        eq(registrations.status, "draft"),
        inArray(registrations.campId, endedCamps),
      ),
    )
    .returning({ id: registrations.id });
  return deleted.length;
}

/**
 * Registers a draft by hand, for a family who called in after sign-up
 * closed (or can't pay online). The office collects the money itself:
 * `amountReceived` now and `amountOwing` later, e.g. at drop-off.
 */
export async function registerDraftManually(params: {
  registrationId: string;
  amountReceived: number;
  amountOwing: number;
  note: string;
  adminUserId: string;
}): Promise<void> {
  const [updated] = await db
    .update(registrations)
    .set({
      status: "registered",
      registeredAt: new Date(),
      pricePaid: params.amountReceived,
      amountOwing: params.amountOwing,
      paidOffline: true,
      adminNotes: params.note.trim() || null,
      registeredBy: params.adminUserId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(registrations.id, params.registrationId),
        // A family paying online at the same moment wins; nothing to undo.
        eq(registrations.status, "draft"),
      ),
    )
    .returning({ id: registrations.id });
  if (!updated) {
    throw new Error("That draft is already registered or no longer exists.");
  }
}
