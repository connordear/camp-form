"use server";

import { and, asc, eq, inArray, ne, notInArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import z from "zod";
import { requireAuth } from "@/lib/auth-helpers";
import { isCampClosed } from "@/lib/camp-signup";
import { db } from "@/lib/data/db";
import {
  campers,
  camps,
  campYearPrices,
  campYears,
  registrations,
  user,
} from "@/lib/data/schema";
import { getUpcomingCampYear } from "@/lib/services/home-service";
import { getRegistrationsForUser } from "@/lib/services/registration-service";
import { campSchema } from "@/lib/types/common-schema";
import type { Camp } from "@/lib/types/common-types";
import { type CampFormUser, saveCampersSchema } from "./schema";

export async function getCamps() {
  return await db.query.camps.findMany();
}

export async function getCampsForYear(year: number): Promise<Camp[]> {
  const rows = await db
    .select()
    .from(camps)
    .innerJoin(campYears, eq(camps.id, campYears.campId))
    // 1. Join prices where CampId AND Year match
    .leftJoin(
      campYearPrices,
      and(
        eq(campYearPrices.campId, campYears.campId),
        eq(campYearPrices.year, campYears.year),
      ),
    )
    .where(eq(campYears.year, year))
    .orderBy(asc(campYears.startDate));

  // 2. Reduce flat rows into nested objects
  const result = rows.reduce<Record<string, Camp>>((acc, row) => {
    const camp = row.camps;
    const campYear = row.camp_years;
    const price = row.camp_year_prices;

    if (!acc[camp.id]) {
      acc[camp.id] = {
        ...camp,
        ...campYear,
        prices: [],
      } as Camp;
    }

    if (price) {
      acc[camp.id].prices.push(price);
    }

    return acc;
  }, {});

  return z.array(campSchema).parse(Object.values(result));
}

/**
 * The user's campers that have a paid or refunded registration in any year.
 * Deleting a camper cascades to its registrations, so these must be kept.
 */
async function getPaidCamperIds(
  executor: Pick<typeof db, "selectDistinct">,
  userId: string,
): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ id: campers.id })
    .from(campers)
    .innerJoin(registrations, eq(registrations.camperId, campers.id))
    .where(and(eq(campers.userId, userId), ne(registrations.status, "draft")));
  return rows.map((r) => r.id);
}

export async function getRegistrations(year: number | null): Promise<
  | {
      user: CampFormUser;
      paidCamperIds: string[];
    }
  | undefined
> {
  const session = await requireAuth();
  const userId = session.user.id;

  const [res, paidCamperIds] = await Promise.all([
    getRegistrationsForUser(userId, year),
    getPaidCamperIds(db, userId),
  ]);

  if (!res) {
    // User doesn't exist yet in our DB - this shouldn't happen with Better Auth
    // since users are created on sign-up, but we handle it gracefully
    return undefined;
  }

  return { user: res, paidCamperIds };
}

/**
 * The form only offers camps still open for sign-up, and only their own
 * prices, but the registrations arrive from the client. Refuse a new draft,
 * or a draft moved to another camp or price, unless the camp is open this
 * year and the price is one of its own. Drafts saved earlier for a camp that
 * has since closed are left alone, so the rest of the form still saves.
 */
async function assertCampsOpen(
  campersData: {
    registrations?: { id: string; campId: string; priceId: string }[];
  }[],
  year: number,
) {
  const regs = campersData.flatMap((c) => c.registrations ?? []);
  if (regs.length === 0) return;

  const [camps, saved] = await Promise.all([
    getCampsForYear(year),
    db
      .select({
        id: registrations.id,
        campId: registrations.campId,
        priceId: registrations.priceId,
      })
      .from(registrations)
      .where(
        inArray(
          registrations.id,
          regs.map((r) => r.id),
        ),
      ),
  ]);
  const campById = new Map(camps.map((c) => [c.id, c]));
  const savedById = new Map(saved.map((r) => [r.id, r]));

  for (const reg of regs) {
    const before = savedById.get(reg.id);
    if (before?.campId === reg.campId && before.priceId === reg.priceId) {
      continue;
    }
    const camp = campById.get(reg.campId);
    if (!camp || isCampClosed(camp)) {
      throw new Error(
        `${camp?.name ?? "That camp"} is closed for sign-up. Please choose another camp.`,
      );
    }
    if (!camp.prices.some((p) => p.id === reg.priceId)) {
      throw new Error(`Please choose a price for ${camp.name}.`);
    }
  }
}

export async function saveRegistrationsForUser(
  rawCampersData: unknown,
): Promise<CampFormUser> {
  const session = await requireAuth();
  const userId = session.user.id;

  const campersData = saveCampersSchema.parse(rawCampersData);
  // The form only holds this year's registrations, so only this year's
  // drafts can have been removed from it.
  const year = await getUpcomingCampYear();
  if (year !== null) await assertCampsOpen(campersData, year);

  return await db.transaction(async (tx) => {
    // 1. Get User
    const userData = await tx.query.user.findFirst({
      where: eq(user.id, userId),
      columns: { id: true },
    });

    if (!userData) throw new Error("User not found");

    const activeCamperIds: string[] = [];

    // --- PROCESS CAMPERS ---
    for (const camper of campersData) {
      // Ownership and timestamps are the server's to set, never the client's.
      const {
        registrations: camperRegistrations,
        userId: _userId,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        ...camperData
      } = camper;

      // A. Unified Upsert for Camper
      // Since 'id' is always a valid CUID, we just try to insert it.
      // If it collides (already exists), we update it, but only if this user
      // owns it: a camper id from another family must not be taken over.
      const [ownedCamper] = await tx
        .insert(campers)
        .values({
          ...camperData,
          userId: userData.id,
        })
        .onConflictDoUpdate({
          target: campers.id,
          set: { ...camperData, updatedAt: new Date() },
          setWhere: eq(campers.userId, userData.id),
        })
        .returning({ id: campers.id });

      if (!ownedCamper) throw new Error("Camper not found");

      activeCamperIds.push(camperData.id);

      // --- PROCESS REGISTRATIONS ---
      const activeRegIds: string[] = [];

      if (camperRegistrations && year !== null) {
        for (const reg of camperRegistrations) {
          // Families only pick a camp, a price and a number of days. Status,
          // payment and refund fields are set by checkout and admins, so a
          // new registration always starts as a draft for the upcoming year.
          const regData = {
            campId: reg.campId,
            priceId: reg.priceId,
            numDays: reg.numDays ?? null,
          };

          // B. Unified Upsert for Registration
          // Only this camper's drafts can be edited; paid and refunded rows
          // (and other campers' rows) are left as they are.
          await tx
            .insert(registrations)
            .values({
              ...regData,
              id: reg.id,
              camperId: camperData.id,
              campYear: year,
              status: "draft",
            })
            .onConflictDoUpdate({
              target: registrations.id,
              set: { ...regData, updatedAt: new Date() },
              setWhere: and(
                eq(registrations.camperId, camperData.id),
                eq(registrations.status, "draft"),
              ),
            });

          activeRegIds.push(reg.id);
        }

        // C. Delete removed drafts
        // "Delete where camperId is X AND id is NOT IN the new list AND status is draft"
        if (activeRegIds.length > 0) {
          await tx
            .delete(registrations)
            .where(
              and(
                eq(registrations.camperId, camperData.id),
                eq(registrations.campYear, year),
                eq(registrations.status, "draft"),
                notInArray(registrations.id, activeRegIds),
              ),
            );
        } else {
          // Edge case: User deleted ALL registrations for this camper
          await tx
            .delete(registrations)
            .where(
              and(
                eq(registrations.camperId, camperData.id),
                eq(registrations.campYear, year),
                eq(registrations.status, "draft"),
              ),
            );
        }
      }
    }

    // --- CLEANUP DELETED CAMPERS ---
    // The form only shows this year's registrations, so a camper can look
    // draft-only there while holding paid registrations from other years.
    // Deleting it would cascade to those, so refuse.
    const removedCamperIds = (
      await tx
        .select({ id: campers.id })
        .from(campers)
        .where(
          and(
            eq(campers.userId, userData.id),
            activeCamperIds.length > 0
              ? notInArray(campers.id, activeCamperIds)
              : undefined,
          ),
        )
    ).map((c) => c.id);

    if (removedCamperIds.length > 0) {
      const paidCamperIds = new Set(await getPaidCamperIds(tx, userData.id));
      if (removedCamperIds.some((id) => paidCamperIds.has(id))) {
        throw new Error(
          "A camper with paid registrations can't be deleted. Please contact us for help.",
        );
      }
      await tx
        .delete(campers)
        .where(
          and(
            eq(campers.userId, userData.id),
            inArray(campers.id, removedCamperIds),
          ),
        );
    }

    // Revalidate AFTER the transaction commits. The layout holds the step
    // status marks.
    revalidatePath("/summer-camp", "layout");

    // 2. Return Fresh Data
    const updatedUser = await tx.query.user.findFirst({
      where: eq(user.id, userData.id),
      with: {
        campers: {
          orderBy: asc(campers.createdAt),
          with: {
            registrations: {
              where:
                year === null ? sql`false` : eq(registrations.campYear, year),
            },
          },
        },
      },
    });

    return updatedUser as CampFormUser;
  });
}
