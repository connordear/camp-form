import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, like } from "drizzle-orm";
import { addDays, campgroundToday } from "@/lib/campground/dates";
import { db } from "./db";
import * as schema from "./schema";

/**
 * Dev data for the drafts work: one sign-in per family situation we expect
 * after rolling a summer over, alongside the bulk drafts `db:seed:users`
 * leaves in the last full summer (roughly what production looks like).
 *
 *   bun run db:seed:drafts              last summer + next summer's camps
 *   bun run db:seed:drafts --past-only  last summer only, i.e. production
 *                                       before the office sets up next year
 *
 * Every family signs in with password `drafts123`. Safe to re-run: it
 * replaces the families and camps it made last time. Run after
 * `db:seed && db:seed:users`.
 */

if (process.env.IS_DEV !== "true") {
  console.error("Draft scenarios can only be seeded with IS_DEV=true");
  process.exit(1);
}

const PASSWORD = "drafts123";
const EMAIL_DOMAIN = "drafts.test";
const CAMP_PREFIX = "Drafts seed: ";
const pastOnly = process.argv.includes("--past-only");
const today = campgroundToday();

// --- Clean up the last run ------------------------------------------------

const oldUsers = await db
  .select({ id: schema.user.id })
  .from(schema.user)
  .where(like(schema.user.email, `%@${EMAIL_DOMAIN}`));
const oldUserIds = oldUsers.map((u) => u.id);
if (oldUserIds.length) {
  // Registrations, details, medical info and contact links cascade.
  await db
    .delete(schema.campers)
    .where(inArray(schema.campers.userId, oldUserIds));
  await db
    .delete(schema.emergencyContacts)
    .where(inArray(schema.emergencyContacts.userId, oldUserIds));
  await db
    .delete(schema.addresses)
    .where(inArray(schema.addresses.userId, oldUserIds));
  await db.delete(schema.user).where(inArray(schema.user.id, oldUserIds));
}
const oldCamps = await db
  .select({ id: schema.camps.id })
  .from(schema.camps)
  .where(like(schema.camps.name, `${CAMP_PREFIX}%`));
const oldCampIds = oldCamps.map((c) => c.id);
if (oldCampIds.length) {
  await db
    .delete(schema.registrations)
    .where(inArray(schema.registrations.campId, oldCampIds));
  await db
    .delete(schema.campYearPrices)
    .where(inArray(schema.campYearPrices.campId, oldCampIds));
  await db
    .delete(schema.campYears)
    .where(inArray(schema.campYears.campId, oldCampIds));
  await db.delete(schema.camps).where(inArray(schema.camps.id, oldCampIds));
}

// --- Camps ----------------------------------------------------------------

type SeedCamp = { id: string; name: string; priceId: string; year: number };

async function campsFor(year: number): Promise<SeedCamp[]> {
  const rows = await db
    .select({
      id: schema.camps.id,
      name: schema.camps.name,
      priceId: schema.campYearPrices.id,
      isDayPrice: schema.campYearPrices.isDayPrice,
      startDate: schema.campYears.startDate,
    })
    .from(schema.campYears)
    .innerJoin(schema.camps, eq(schema.camps.id, schema.campYears.campId))
    .innerJoin(
      schema.campYearPrices,
      and(
        eq(schema.campYearPrices.campId, schema.campYears.campId),
        eq(schema.campYearPrices.year, schema.campYears.year),
      ),
    )
    .where(eq(schema.campYears.year, year));
  const byCamp = new Map<string, SeedCamp & { startDate: string }>();
  for (const r of rows.filter((r) => r.priceId && !r.isDayPrice)) {
    if (!r.name.startsWith(CAMP_PREFIX) && !byCamp.has(r.id)) {
      byCamp.set(r.id, { ...r, year });
    }
  }
  return [...byCamp.values()].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
}

// Last summer: the latest year with a full set of camps, all of them over.
const fullYears = await db
  .select({
    year: schema.campYears.year,
    lastEnd: schema.campYears.endDate,
  })
  .from(schema.campYears);
const yearEnds = new Map<number, { count: number; lastEnd: string }>();
for (const { year, lastEnd } of fullYears) {
  const y = yearEnds.get(year) ?? { count: 0, lastEnd: "" };
  yearEnds.set(year, {
    count: y.count + 1,
    lastEnd: lastEnd > y.lastEnd ? lastEnd : y.lastEnd,
  });
}
const pastYear = [...yearEnds]
  .filter(([, y]) => y.count >= 4 && y.lastEnd < today)
  .map(([year]) => year)
  .sort((a, b) => b - a)[0];
if (!pastYear) {
  throw new Error(
    "Need a past summer with 4+ camps, all over: run bun run db:seed first",
  );
}
const nextYear = pastYear + 1;
const pastCamps = await campsFor(pastYear);

/** Copies last summer's camps and prices into next year, a year later. */
async function ensureNextYearCamps() {
  const shift = (date: string) =>
    `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
  const baseYears = await db
    .select()
    .from(schema.campYears)
    .where(eq(schema.campYears.year, pastYear));
  const real = baseYears.filter((y) =>
    pastCamps.some((c) => c.id === y.campId),
  );
  await db
    .insert(schema.campYears)
    .values(
      real.map((y) => ({
        campId: y.campId,
        year: nextYear,
        startDate: shift(y.startDate),
        endDate: shift(y.endDate),
        capacity: y.capacity,
      })),
    )
    .onConflictDoNothing();
  const basePrices = await db
    .select()
    .from(schema.campYearPrices)
    .where(eq(schema.campYearPrices.year, pastYear));
  const existing = await db
    .select({ campId: schema.campYearPrices.campId })
    .from(schema.campYearPrices)
    .where(eq(schema.campYearPrices.year, nextYear));
  const priced = new Set(existing.map((p) => p.campId));
  const missing = basePrices.filter(
    (p) => real.some((y) => y.campId === p.campId) && !priced.has(p.campId),
  );
  if (missing.length) {
    await db
      .insert(schema.campYearPrices)
      .values(missing.map(({ id: _id, ...p }) => ({ ...p, year: nextYear })));
  }
}

/**
 * A camp in next year's list with dates relative to today, so the drafts
 * view has "Sign-up closed" and "Camp ended" rows without waiting for summer.
 */
async function datedCamp(
  label: string,
  startInDays: number,
  lengthDays: number,
) {
  const [camp] = await db
    .insert(schema.camps)
    .values({
      name: `${CAMP_PREFIX}${label}`,
      description: "Created by seed-draft-scenarios",
    })
    .returning();
  await db.insert(schema.campYears).values({
    campId: camp.id,
    year: nextYear,
    startDate: addDays(today, startInDays),
    endDate: addDays(today, startInDays + lengthDays),
    capacity: 10,
  });
  const [full, daily] = await db
    .insert(schema.campYearPrices)
    .values([
      { name: "Full week", campId: camp.id, year: nextYear, price: 40000 },
      {
        name: "Per day",
        campId: camp.id,
        year: nextYear,
        price: 9000,
        isDayPrice: true,
      },
    ])
    .returning();
  return {
    id: camp.id,
    name: camp.name,
    priceId: full.id,
    dayPriceId: daily.id,
    year: nextYear,
  };
}

let nextCamps: SeedCamp[] = [];
let lateCamp: Awaited<ReturnType<typeof datedCamp>> | null = null;
let overCamp: Awaited<ReturnType<typeof datedCamp>> | null = null;
if (!pastOnly) {
  await ensureNextYearCamps();
  // Only last summer's camps carried over, not anything else filed there.
  nextCamps = (await campsFor(nextYear)).filter((c) =>
    pastCamps.some((p) => p.id === c.id),
  );
  // Starts in 3 days: past the 5-day cutoff, so only the office can register.
  lateCamp = await datedCamp("Late Sign-up", 3, 4);
  // Ended last week, but in next year's list: what families see mid-summer
  // for a July draft once July is over.
  overCamp = await datedCamp("Already Over", -10, 3);
}

// --- Families -------------------------------------------------------------

const hashedPassword = await hashPassword(PASSWORD);

async function family(slug: string, name: string) {
  const [u] = await db
    .insert(schema.user)
    .values({
      name,
      email: `${slug}@${EMAIL_DOMAIN}`,
      emailVerified: true,
      role: "user",
    })
    .returning();
  await db.insert(schema.account).values({
    accountId: u.id,
    providerId: "credential",
    userId: u.id,
    password: hashedPassword,
  });
  const [address] = await db
    .insert(schema.addresses)
    .values({
      userId: u.id,
      addressLine1: "1 Lakeshore Rd",
      city: "Mulhurst Bay",
      stateProv: "AB",
      country: "Canada",
      postalZip: "T0C 2C0",
      isDefault: true,
    })
    .returning();
  const contacts = await db
    .insert(schema.emergencyContacts)
    .values(
      [1, 2].map((n) => ({
        userId: u.id,
        name: `${name.split(" ")[0]} Contact ${n}`,
        phone: `780-555-01${String(n).padStart(2, "0")}`,
        relationship: "parent",
      })),
    )
    .returning();
  return { userId: u.id, addressId: address.id, contacts, email: u.email };
}

type Family = Awaited<ReturnType<typeof family>>;

async function camper(
  fam: Family,
  firstName: string,
  lastName: string,
  {
    // The camp year a parent last confirmed medical info for; null for none.
    medicalFor = null as number | null,
    contacts = true,
    profile = true,
  } = {},
) {
  const [c] = await db
    .insert(schema.campers)
    .values({
      userId: fam.userId,
      addressId: fam.addressId,
      firstName,
      lastName,
      dateOfBirth: "2014-05-01",
      ...(profile && {
        gender: "Other",
        shirtSize: "YM",
        swimmingLevel: "Beginner",
        hasBeenToCamp: true,
      }),
    })
    .returning();
  if (medicalFor !== null) {
    await db.insert(schema.medicalInfo).values({
      camperId: c.id,
      healthCareNumber: "123456789",
      familyDoctor: "Dr Seed",
      doctorPhone: "780-555-0100",
      confirmedForYear: medicalFor,
    });
  }
  if (contacts) {
    await db.insert(schema.camperEmergencyContacts).values(
      fam.contacts.map((ec, i) => ({
        camperId: c.id,
        emergencyContactId: ec.id,
        priority: i + 1,
      })),
    );
  }
  return c.id;
}

async function registration(
  camperId: string,
  camp: SeedCamp,
  {
    status = "draft" as "draft" | "registered",
    signed = true,
    priceId = camp.priceId,
    numDays = null as number | null,
    stripeSessionId = null as string | null,
  } = {},
) {
  const [r] = await db
    .insert(schema.registrations)
    .values({
      campId: camp.id,
      campYear: camp.year,
      priceId,
      camperId,
      status,
      numDays,
      stripeSessionId,
      ...(status === "registered" && {
        pricePaid: 46350,
        registeredAt: new Date(`${camp.year}-05-01T12:00:00Z`),
        stripePaymentIntentId: "pi_seed_drafts",
      }),
    })
    .returning();
  if (signed) {
    await db.insert(schema.registrationDetails).values({
      registrationId: r.id,
      parentSignature: "Seed Parent",
    });
  }
  return r.id;
}

const [pastA, pastB] = pastCamps;
const [nextA, nextB] = nextCamps;
const made: { email: string; expect: string }[] = [];

// 1. Finished every form last summer but never paid. The most common prod
//    case: the camper and their answers should be waiting for them.
{
  const f = await family("lapsed", "Lena Lapsed");
  const c = await camper(f, "Lila", "Lapsed", { medicalFor: pastYear });
  await registration(c, pastA);
  made.push({
    email: f.email,
    expect: `Lila listed with a Register button, no ${nextYear} camps chosen; medical shown read-only to re-confirm; Lila can be deleted (no paid history).`,
  });
}

// 2. Gave up on last summer's first step: a bare camper, nothing else.
{
  const f = await family("barely-started", "Bram Barely");
  const c = await camper(f, "Bea", "Barely", {
    contacts: false,
    profile: false,
  });
  await registration(c, pastB, { signed: false });
  made.push({
    email: f.email,
    expect:
      "Bea is there by name only; every form starts empty, with no stale medical to confirm.",
  });
}

// 3. Abandoned Stripe checkout last summer (session id, still a draft).
{
  const f = await family("abandoned-checkout", "Abe Abandoned");
  const c = await camper(f, "Ari", "Abandoned", { medicalFor: pastYear });
  await registration(c, pastA, { stripeSessionId: "cs_seed_abandoned" });
  made.push({
    email: f.email,
    expect: `Like lapsed; the old session id must not make the ${pastYear} draft look paid anywhere.`,
  });
}

// 4. Siblings: one paid last summer, one stopped at a draft.
{
  const f = await family("siblings", "Sam Siblings");
  const paid = await camper(f, "Sky", "Siblings", { medicalFor: pastYear });
  const draft = await camper(f, "Sol", "Siblings", { medicalFor: pastYear });
  await registration(paid, pastA, { status: "registered" });
  await registration(draft, pastB);
  if (nextA) await registration(paid, nextA, { signed: false });
  made.push({
    email: f.email,
    expect: `Sky can't be deleted (paid ${pastYear}); Sol can. ${pastOnly ? "" : `Sky has a ${nextYear} draft needing medical re-confirm and a signature.`} Past registrations shows Sky's ${pastYear} camp only.`,
  });
}

if (!pastOnly && lateCamp && overCamp && nextA && nextB) {
  // 5. This summer, open camp, ready to pay.
  {
    const f = await family("ready", "Rae Ready");
    const c = await camper(f, "Rio", "Ready", { medicalFor: nextYear });
    await registration(c, nextB);
    made.push({
      email: f.email,
      expect: "Checkout shows Ready; admin Drafts: Open, 5/5, Next: Payment.",
    });
  }
  // 6. Past the cutoff with every form done: the office registers them.
  {
    const f = await family("late-ready", "Lou Late");
    const c = await camper(f, "Lux", "Late", { medicalFor: nextYear });
    await registration(c, lateCamp);
    made.push({
      email: f.email,
      expect:
        "Family: 'Online sign-up has closed, contact the office', no Pay button. Admin Drafts: Sign-up closed, Register by hand.",
    });
  }
  // 7. Past the cutoff, forms unfinished, day price × 3.
  {
    const f = await family("late-incomplete", "Lee Lateish");
    const c = await camper(f, "Lia", "Lateish", {
      medicalFor: pastYear,
      contacts: false,
    });
    await registration(c, lateCamp, {
      signed: false,
      priceId: lateCamp.dayPriceId,
      numDays: 3,
    });
    made.push({
      email: f.email,
      expect:
        "Closed note plus 'finish the forms in the meantime'; admin price $270.00 (3 × $90).",
    });
  }
  // 8. A draft for a camp in this year's list that is already over.
  {
    const f = await family("over", "Ollie Over");
    const c = await camper(f, "Oz", "Over", { medicalFor: nextYear });
    await registration(c, overCamp);
    await registration(c, nextA);
    made.push({
      email: f.email,
      expect:
        "Admin: one Camp ended + one Open. Family: what does the ended camp's draft say? (Today it says to call about a late registration.)",
    });
  }
}

console.log(
  `\nDraft scenarios: last summer ${pastYear}${pastOnly ? " (no next-year camps)" : `, next ${nextYear}`}`,
);
console.log(`Sign in with password ${PASSWORD}:\n`);
for (const m of made) console.log(`  ${m.email}\n    ${m.expect}\n`);
console.log(
  `Admin: /admin/${pastYear}/drafts (bulk + ended)${pastOnly ? "" : `, /admin/${nextYear}/drafts`}`,
);
process.exit(0);
