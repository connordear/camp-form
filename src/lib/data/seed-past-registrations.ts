import { and, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import * as schema from "./schema";

/**
 * Dev data for past summers: gives the admin account a few campers with
 * paid (and one refunded) registrations from earlier years, so Past
 * registrations, "From past years" and the medical re-confirm prompts have
 * something to show. Copies the latest year's camps back to the two years
 * before it. Safe to re-run: it replaces the campers it made last time.
 */

if (process.env.IS_DEV !== "true") {
  console.error("Past registrations can only be seeded with IS_DEV=true");
  process.exit(1);
}

const EMAIL = process.env.SEED_EMAIL ?? "admin@test.com";
const SEED_LAST_NAME = "Pastyear";

const [owner] = await db
  .select({ id: schema.user.id })
  .from(schema.user)
  .where(eq(schema.user.email, EMAIL));
if (!owner) throw new Error(`No user ${EMAIL}; run bun run db:seed:users`);

// The camps of the most recent full summer, by name.
const years = await db
  .selectDistinct({ year: schema.campYears.year })
  .from(schema.campYears);
const campsByYear = await db
  .select({
    id: schema.camps.id,
    name: schema.camps.name,
    year: schema.campYears.year,
    startDate: schema.campYears.startDate,
    endDate: schema.campYears.endDate,
    capacity: schema.campYears.capacity,
  })
  .from(schema.campYears)
  .innerJoin(schema.camps, eq(schema.camps.id, schema.campYears.campId));
const baseYear = years
  .map((y) => y.year)
  .sort((a, b) => b - a)
  .find((y) => campsByYear.filter((c) => c.year === y).length >= 4);
if (!baseYear) throw new Error("Seed camps first: bun run db:seed");
const baseCamps = campsByYear.filter((c) => c.year === baseYear);
const camp = (name: string) => {
  const c = baseCamps.find((c) => c.name === name);
  if (!c) throw new Error(`No ${baseYear} camp named ${name}`);
  return c;
};

const shiftYear = (date: string, by: number) =>
  `${Number(date.slice(0, 4)) - by}${date.slice(4)}`;

// Copy each camp and its prices back one and two years.
const basePrices = await db
  .select()
  .from(schema.campYearPrices)
  .where(eq(schema.campYearPrices.year, baseYear));
for (const back of [1, 2]) {
  const year = baseYear - back;
  await db
    .insert(schema.campYears)
    .values(
      baseCamps.map((c) => ({
        campId: c.id,
        year,
        startDate: shiftYear(c.startDate, back),
        endDate: shiftYear(c.endDate, back),
        capacity: c.capacity,
      })),
    )
    .onConflictDoNothing();
  const existing = await db
    .select()
    .from(schema.campYearPrices)
    .where(eq(schema.campYearPrices.year, year));
  const missing = basePrices.filter(
    (p) => !existing.some((e) => e.campId === p.campId && e.name === p.name),
  );
  if (missing.length) {
    await db.insert(schema.campYearPrices).values(
      missing.map(({ id: _id, ...p }) => ({
        ...p,
        year,
        // A little cheaper each year back.
        price: Math.round((p.price * (1 - 0.03 * back)) / 5) * 5,
      })),
    );
  }
}

const allPrices = await db.select().from(schema.campYearPrices);
const priceFor = (campName: string, year: number) => {
  const { id: campId } = camp(campName);
  const p = allPrices.find(
    (p) => p.campId === campId && p.year === year && !p.isDayPrice,
  );
  if (!p) throw new Error(`No price for ${campName} ${year}`);
  return p;
};

// Start over with the campers this script made before.
await db
  .delete(schema.campers)
  .where(
    and(
      eq(schema.campers.userId, owner.id),
      eq(schema.campers.lastName, SEED_LAST_NAME),
    ),
  );

type PastRegistration = {
  camp: string;
  back: number;
  status?: "registered" | "refunded";
};
const CAMPERS: {
  firstName: string;
  dateOfBirth: string;
  registrations: PastRegistration[];
}[] = [
  {
    // Came every year, most recently last summer.
    firstName: "Maya",
    dateOfBirth: "2013-04-17",
    registrations: [
      { camp: "2-Night Mini Camp", back: 2 },
      { camp: "Kids Camp", back: 1 },
      { camp: "Kids Camp", back: 0 },
      { camp: "MADD Camp", back: 0 },
    ],
  },
  {
    // Last summer only.
    firstName: "Eli",
    dateOfBirth: "2017-09-02",
    registrations: [{ camp: "2-Night Mini Camp", back: 0 }],
  },
  {
    // Skipped last summer; one cancelled camp.
    firstName: "Sam",
    dateOfBirth: "2009-11-23",
    registrations: [
      { camp: "Youth Camp", back: 2 },
      { camp: "Youth Camp", back: 1 },
      { camp: "LIT Camp", back: 1, status: "refunded" },
    ],
  },
];

for (const c of CAMPERS) {
  const lastYear = Math.max(...c.registrations.map((r) => baseYear - r.back));
  const [camper] = await db
    .insert(schema.campers)
    .values({
      userId: owner.id,
      firstName: c.firstName,
      lastName: SEED_LAST_NAME,
      dateOfBirth: c.dateOfBirth,
      gender: "Other",
      swimmingLevel: "Intermediate",
      shirtSize: "YL",
      hasBeenToCamp: true,
    })
    .returning();
  await db.insert(schema.medicalInfo).values({
    camperId: camper.id,
    healthCareNumber: "123456789",
    familyDoctor: "Dr Example",
    doctorPhone: "780-555-0100",
    confirmedForYear: lastYear,
  });
  for (const r of c.registrations) {
    const year = baseYear - r.back;
    const price = priceFor(r.camp, year);
    const refunded = r.status === "refunded";
    const [reg] = await db
      .insert(schema.registrations)
      .values({
        campId: camp(r.camp).id,
        campYear: year,
        priceId: price.id,
        camperId: camper.id,
        status: r.status ?? "registered",
        registeredAt: new Date(`${year}-05-01T12:00:00Z`),
        pricePaid: price.price,
        ...(refunded && {
          refundedAt: new Date(`${year}-06-01T12:00:00Z`),
          refundAmount: price.price,
          refundReason: "Plans changed",
        }),
      })
      .returning();
    await db.insert(schema.registrationDetails).values({
      registrationId: reg.id,
      parentSignature: "Example Parent",
    });
  }
}

const seeded = await db
  .select({ id: schema.campers.id })
  .from(schema.campers)
  .where(
    and(
      eq(schema.campers.userId, owner.id),
      inArray(
        schema.campers.firstName,
        CAMPERS.map((c) => c.firstName),
      ),
      eq(schema.campers.lastName, SEED_LAST_NAME),
    ),
  );
console.log(
  `Seeded ${seeded.length} campers with registrations from ${baseYear - 2}–${baseYear} for ${EMAIL}`,
);
process.exit(0);
