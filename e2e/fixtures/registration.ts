import { and, eq, inArray } from "drizzle-orm";
import { addDays, campgroundToday } from "@/lib/campground/dates";
import { db } from "@/lib/data/db";
import * as schema from "@/lib/data/schema";

export const E2E_CAMP_NAME = "E2E Test Camp";
export const E2E_CAMPER = { firstName: "Eetoo", lastName: "Testcamper" };

async function userIdFor(email: string): Promise<string> {
  const [u] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email));
  if (!u) throw new Error(`No user ${email}; run bun run db:seed:users`);
  return u.id;
}

/** Remove everything a previous run created for this user and the test camp. */
export async function cleanupRegistrationFixture(email: string) {
  const userId = await userIdFor(email);
  const camps = await db
    .select({ id: schema.camps.id })
    .from(schema.camps)
    .where(eq(schema.camps.name, E2E_CAMP_NAME));
  const campIds = camps.map((c) => c.id);

  const campers = await db
    .select({ id: schema.campers.id })
    .from(schema.campers)
    .where(
      and(
        eq(schema.campers.userId, userId),
        eq(schema.campers.firstName, E2E_CAMPER.firstName),
        eq(schema.campers.lastName, E2E_CAMPER.lastName),
      ),
    );
  const camperIds = campers.map((c) => c.id);

  if (camperIds.length) {
    // Registrations, details, medical info and contact links cascade.
    await db
      .delete(schema.campers)
      .where(inArray(schema.campers.id, camperIds));
  }
  await db
    .delete(schema.emergencyContacts)
    .where(
      and(
        eq(schema.emergencyContacts.userId, userId),
        eq(schema.emergencyContacts.name, "E2E Contact"),
      ),
    );
  if (campIds.length) {
    await db
      .delete(schema.registrations)
      .where(inArray(schema.registrations.campId, campIds));
    await db
      .delete(schema.campYearPrices)
      .where(inArray(schema.campYearPrices.campId, campIds));
    await db
      .delete(schema.campYears)
      .where(inArray(schema.campYears.campId, campIds));
    await db.delete(schema.camps).where(inArray(schema.camps.id, campIds));
  }
}

/**
 * A complete draft registration, ready to pay, for a camp starting soon in
 * the current year. Registration lists the earliest year with a camp not yet
 * over, so the fixture camp has to stay inside the current year, which needs
 * at least a week left in it.
 */
export async function createRegistrationFixture(
  email: string,
  {
    // 7 keeps the camp clear of the 5-day sign-up cutoff; 5 or less puts the
    // draft past it.
    startInDays = 7,
  }: { startInDays?: number } = {},
) {
  await cleanupRegistrationFixture(email);
  const userId = await userIdFor(email);

  const today = campgroundToday();
  const year = Number(today.slice(0, 4));
  const startDate = addDays(today, startInDays);
  const endDate = addDays(startDate, 2);
  if (Number(endDate.slice(0, 4)) !== year) {
    throw new Error("Registration fixture needs a camp inside the current year");
  }

  const [camp] = await db
    .insert(schema.camps)
    .values({ name: E2E_CAMP_NAME, description: "Created by e2e tests" })
    .returning();
  await db.insert(schema.campYears).values({
    campId: camp.id,
    year,
    startDate,
    endDate,
    capacity: 10,
  });
  const [price] = await db
    .insert(schema.campYearPrices)
    .values({ name: "E2E Price", campId: camp.id, year, price: 10000 })
    .returning();

  const [camper] = await db
    .insert(schema.campers)
    .values({
      userId,
      ...E2E_CAMPER,
      dateOfBirth: "2015-06-01",
      gender: "Other",
      shirtSize: "YM",
      swimmingLevel: "Beginner",
    })
    .returning();
  await db.insert(schema.medicalInfo).values({
    camperId: camper.id,
    healthCareNumber: "123456789",
    familyDoctor: "Dr E2E",
    doctorPhone: "780-555-0100",
    confirmedForYear: year,
  });
  const [contact] = await db
    .insert(schema.emergencyContacts)
    .values({
      userId,
      name: "E2E Contact",
      phone: "780-555-0101",
      relationship: "parent",
    })
    .returning();
  await db.insert(schema.camperEmergencyContacts).values({
    camperId: camper.id,
    emergencyContactId: contact.id,
    priority: 1,
  });
  const [registration] = await db
    .insert(schema.registrations)
    .values({
      campId: camp.id,
      campYear: year,
      priceId: price.id,
      camperId: camper.id,
    })
    .returning();
  await db.insert(schema.registrationDetails).values({
    registrationId: registration.id,
    parentSignature: "E2E Parent",
  });

  return {
    registrationId: registration.id,
    campId: camp.id,
    year,
    startDate,
    endDate,
  };
}

export async function getRegistrationStatus(id: string) {
  const [r] = await db
    .select({
      status: schema.registrations.status,
      pricePaid: schema.registrations.pricePaid,
      amountOwing: schema.registrations.amountOwing,
      paidOffline: schema.registrations.paidOffline,
      adminNotes: schema.registrations.adminNotes,
    })
    .from(schema.registrations)
    .where(eq(schema.registrations.id, id));
  return r;
}

/**
 * A draft registration for a camp in an earlier year, which the overview
 * should neither show nor delete when the family saves.
 */
export async function createPastYearDraftFixture(email: string) {
  await cleanupRegistrationFixture(email);
  const userId = await userIdFor(email);
  const year = Number(campgroundToday().slice(0, 4)) - 1;

  const [camp] = await db
    .insert(schema.camps)
    .values({ name: E2E_CAMP_NAME, description: "Created by e2e tests" })
    .returning();
  await db.insert(schema.campYears).values({
    campId: camp.id,
    year,
    startDate: `${year}-07-01`,
    endDate: `${year}-07-03`,
    capacity: 10,
  });
  const [price] = await db
    .insert(schema.campYearPrices)
    .values({ name: "E2E Price", campId: camp.id, year, price: 10000 })
    .returning();
  const [camper] = await db
    .insert(schema.campers)
    .values({ userId, ...E2E_CAMPER, dateOfBirth: "2015-06-01" })
    .returning();
  const [registration] = await db
    .insert(schema.registrations)
    .values({
      campId: camp.id,
      campYear: year,
      priceId: price.id,
      camperId: camper.id,
    })
    .returning();

  return { registrationId: registration.id, camperId: camper.id, year };
}

export async function registrationExists(id: string) {
  const rows = await db
    .select({ id: schema.registrations.id })
    .from(schema.registrations)
    .where(eq(schema.registrations.id, id));
  return rows.length > 0;
}

/**
 * A camper who came last summer: a paid registration for a camp in the
 * previous year, medical info confirmed for that year, emergency contacts on
 * file, and no shirt size (so their Camper info form would not validate). A
 * camp in the current year is open for them. With `registerThisYear` they
 * also have a draft for it, missing the Camp info signature (unless
 * `signed`) and this year's medical confirmation.
 */
export async function createPastYearPaidFixture(
  email: string,
  {
    registerThisYear = false,
    signed = false,
  }: { registerThisYear?: boolean; signed?: boolean } = {},
) {
  await cleanupRegistrationFixture(email);
  const userId = await userIdFor(email);

  const today = campgroundToday();
  const year = Number(today.slice(0, 4));
  const pastYear = year - 1;
  const startDate = addDays(today, 7); // past the 5-day registration cutoff
  const endDate = addDays(startDate, 2);
  if (Number(endDate.slice(0, 4)) !== year) {
    throw new Error("Registration fixture needs a camp inside the current year");
  }

  const [pastCamp, thisCamp] = await db
    .insert(schema.camps)
    .values([
      { name: E2E_CAMP_NAME, description: "Created by e2e tests" },
      { name: E2E_CAMP_NAME, description: "Created by e2e tests" },
    ])
    .returning();
  await db.insert(schema.campYears).values([
    {
      campId: pastCamp.id,
      year: pastYear,
      startDate: `${pastYear}-07-01`,
      endDate: `${pastYear}-07-03`,
      capacity: 10,
    },
    { campId: thisCamp.id, year, startDate, endDate, capacity: 10 },
  ]);
  const [pastPrice, thisPrice] = await db
    .insert(schema.campYearPrices)
    .values([
      { name: "E2E Price", campId: pastCamp.id, year: pastYear, price: 10000 },
      { name: "E2E Price", campId: thisCamp.id, year, price: 10000 },
    ])
    .returning();

  const [camper] = await db
    .insert(schema.campers)
    .values({
      userId,
      ...E2E_CAMPER,
      dateOfBirth: "2015-06-01",
      gender: "Other",
      swimmingLevel: "Beginner",
    })
    .returning();
  await db.insert(schema.medicalInfo).values({
    camperId: camper.id,
    healthCareNumber: "123456789",
    familyDoctor: "Dr E2E",
    doctorPhone: "780-555-0100",
    // Confirmed last summer, so it needs confirming again for this one.
    confirmedForYear: pastYear,
  });
  const contacts = await db
    .insert(schema.emergencyContacts)
    .values(
      [1, 2].map((n) => ({
        userId,
        name: "E2E Contact",
        phone: `780-555-010${n}`,
        relationship: "parent",
      })),
    )
    .returning();
  await db.insert(schema.camperEmergencyContacts).values(
    contacts.map((c, i) => ({
      camperId: camper.id,
      emergencyContactId: c.id,
      priority: i + 1,
    })),
  );
  const [pastRegistration] = await db
    .insert(schema.registrations)
    .values({
      campId: pastCamp.id,
      campYear: pastYear,
      priceId: pastPrice.id,
      camperId: camper.id,
      status: "registered",
      registeredAt: new Date(`${pastYear}-05-01T12:00:00Z`),
      pricePaid: 10500,
    })
    .returning();
  await db.insert(schema.registrationDetails).values({
    registrationId: pastRegistration.id,
    parentSignature: "E2E Parent",
  });

  let thisYearRegistrationId: string | null = null;
  if (registerThisYear) {
    // Shirt size too, so only the signature is missing.
    await db
      .update(schema.campers)
      .set({ shirtSize: "YM" })
      .where(eq(schema.campers.id, camper.id));
    const [draft] = await db
      .insert(schema.registrations)
      .values({
        campId: thisCamp.id,
        campYear: year,
        priceId: thisPrice.id,
        camperId: camper.id,
      })
      .returning();
    thisYearRegistrationId = draft.id;
    if (signed) {
      await db.insert(schema.registrationDetails).values({
        registrationId: draft.id,
        parentSignature: "E2E Parent",
      });
    }
  }

  return {
    camperId: camper.id,
    pastRegistrationId: pastRegistration.id,
    thisYearRegistrationId,
    year,
    pastYear,
  };
}

export async function camperExists(id: string) {
  const rows = await db
    .select({ id: schema.campers.id })
    .from(schema.campers)
    .where(eq(schema.campers.id, id));
  return rows.length > 0;
}
