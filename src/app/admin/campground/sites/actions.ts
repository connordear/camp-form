"use server";

import { and, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { UserError, withUserErrors } from "@/lib/action-result";
import { adminAction } from "@/lib/auth-helpers";
import { campgroundToday } from "@/lib/campground/dates";
import {
  clampMapPercent,
  duplicateSiteName,
} from "@/lib/campground/site-names";
import { db } from "@/lib/data/db";
import {
  PG_FOREIGN_KEY_VIOLATION,
  PG_UNIQUE_VIOLATION,
  pgErrorCode,
} from "@/lib/data/pg-errors";
import {
  AMENITY_KINDS,
  type AmenityKind,
  bookingNights,
  campgroundAmenities,
  campsites,
} from "@/lib/data/schema";
import { getAllSites } from "@/lib/services/campground-service";
import { lockSites } from "@/lib/services/night-claims";
import {
  campsiteFormSchema,
  campsiteUpdateSchema,
  campsiteValuesForKind,
} from "@/lib/types/campground-schemas";

const SITES_PATH = "/admin/campground/sites";

// Site names are unique ignoring case and surrounding spaces (see the
// campsites_name_unique index).
function isNameTaken(err: unknown): boolean {
  return pgErrorCode(err) === PG_UNIQUE_VIOLATION;
}

function nameTakenError(name: string): UserError {
  return new UserError(
    `A site named "${name}" already exists. Choose a different name.`,
  );
}

export const createSite = adminAction(
  withUserErrors(async (data: unknown) => {
    const validated = campsiteValuesForKind(campsiteFormSchema.parse(data));
    try {
      const [site] = await db.insert(campsites).values(validated).returning();
      revalidatePath(SITES_PATH);
      return site;
    } catch (err) {
      if (isNameTaken(err)) throw nameTakenError(validated.name);
      throw err;
    }
  }),
);

export const updateSite = adminAction(
  withUserErrors(async (data: unknown) => {
    const { id, ...values } = campsiteValuesForKind(
      campsiteUpdateSchema.parse(data),
    );
    // Sites and areas store their nights differently (see claimNights), so
    // a site's kind stays put while it has nights still to come. The site
    // lock makes the check and the update one step: claims and blocks take
    // the same lock, so none can land in between.
    try {
      const site = await db.transaction(async (tx) => {
        const [current] = await lockSites(tx, [id]);
        if (!current) throw new UserError("Site not found");
        if (current.kind !== values.kind) {
          const [upcoming] = await tx
            .select({ night: bookingNights.night })
            .from(bookingNights)
            .where(
              and(
                eq(bookingNights.siteId, id),
                gte(bookingNights.night, campgroundToday()),
              ),
            )
            .limit(1);
          if (upcoming) {
            throw new UserError(
              "This site has upcoming bookings or blocked nights, so it can't switch between a site and a shared area. Cancel or unblock them first, or add a new one instead.",
            );
          }
        }
        const [updated] = await tx
          .update(campsites)
          .set(values)
          .where(eq(campsites.id, id))
          .returning();
        if (!updated) throw new UserError("Site not found");
        return updated;
      });
      revalidatePath(SITES_PATH);
      return site;
    } catch (err) {
      if (isNameTaken(err)) throw nameTakenError(values.name);
      throw err;
    }
  }),
);

export const setSiteActive = adminAction(
  withUserErrors(
    async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const [site] = await db
        .update(campsites)
        .set({ isActive: Boolean(isActive) })
        .where(eq(campsites.id, String(id)))
        .returning();
      if (!site) throw new UserError("Site not found");
      revalidatePath(SITES_PATH);
      return site;
    },
  ),
);

const DUPLICATE_ATTEMPTS = 3;

/**
 * Copy a site with a new name (see duplicateSiteName). The copy goes to the
 * end of the list and is not placed on the map, so markers never overlap.
 */
export const duplicateSite = adminAction(
  withUserErrors(async (id: string) => {
    // Two duplicates at once can pick the same name; the unique index refuses
    // the second, which then picks again from the fresh list.
    for (let attempt = 1; ; attempt++) {
      const sites = await getAllSites();
      const site = sites.find((s) => s.id === String(id));
      if (!site) throw new UserError("Site not found");

      try {
        const [copy] = await db
          .insert(campsites)
          .values({
            name: duplicateSiteName(
              site.name,
              sites.map((s) => s.name),
            ),
            features: site.features,
            nightlyRate: site.nightlyRate,
            maxOccupancy: site.maxOccupancy,
            maxTrailerLength: site.maxTrailerLength,
            kind: site.kind,
            capacity: site.capacity,
            description: site.description,
            isActive: site.isActive,
            sortOrder: Math.max(...sites.map((s) => s.sortOrder)) + 1,
          })
          .returning();
        revalidatePath(SITES_PATH);
        return copy;
      } catch (err) {
        if (!isNameTaken(err)) throw err;
        if (attempt >= DUPLICATE_ATTEMPTS) {
          throw new UserError("Could not duplicate the site. Try again.");
        }
      }
    }
  }),
);

/**
 * Delete a site that has never been used. The `restrict` foreign keys refuse
 * the delete while a booking or a blocked night references the site; such
 * sites must be deactivated instead.
 */
export const deleteSite = adminAction(
  withUserErrors(async (id: string) => {
    try {
      const [site] = await db
        .delete(campsites)
        .where(eq(campsites.id, String(id)))
        .returning();
      if (!site) throw new UserError("Site not found");
      revalidatePath(SITES_PATH);
      return site;
    } catch (err) {
      if (pgErrorCode(err) === PG_FOREIGN_KEY_VIOLATION) {
        throw new UserError(
          "This site has bookings or blocked nights and cannot be deleted. Deactivate it instead.",
        );
      }
      throw err;
    }
  }),
);

/** Put a site's marker on the map, or take it off with nulls. */
export const setSiteMapPosition = adminAction(
  withUserErrors(
    async ({
      id,
      mapX,
      mapY,
    }: {
      id: string;
      mapX: number | null;
      mapY: number | null;
    }) => {
      const place = mapX !== null && mapY !== null;
      if (place && (!Number.isFinite(mapX) || !Number.isFinite(mapY))) {
        throw new UserError("Invalid map position");
      }
      const [site] = await db
        .update(campsites)
        .set({
          mapX: place ? clampMapPercent(Number(mapX)) : null,
          mapY: place ? clampMapPercent(Number(mapY)) : null,
        })
        .where(eq(campsites.id, String(id)))
        .returning();
      if (!site) throw new UserError("Site not found");
      revalidatePath(SITES_PATH);
      revalidatePath("/campground", "layout");
      return site;
    },
  ),
);

function parseMapPoint(mapX: unknown, mapY: unknown) {
  const x = Number(mapX);
  const y = Number(mapY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new UserError("Invalid map position");
  }
  return { mapX: clampMapPercent(x), mapY: clampMapPercent(y) };
}

function revalidateMaps() {
  revalidatePath(SITES_PATH);
  revalidatePath("/campground", "layout");
  revalidatePath("/admin/campground/bookings", "layout");
}

/** Add a washroom, picnic area and the like to the map. */
export const createAmenity = adminAction(
  withUserErrors(
    async ({
      kind,
      mapX,
      mapY,
    }: {
      kind: AmenityKind;
      mapX: number;
      mapY: number;
    }) => {
      if (!AMENITY_KINDS.includes(kind)) {
        throw new UserError("Unknown amenity");
      }
      const [amenity] = await db
        .insert(campgroundAmenities)
        .values({ kind, ...parseMapPoint(mapX, mapY) })
        .returning();
      revalidateMaps();
      return amenity;
    },
  ),
);

/** Move an amenity, or rename it (an empty label falls back to its kind). */
export const updateAmenity = adminAction(
  withUserErrors(
    async ({
      id,
      ...changes
    }: {
      id: string;
      mapX?: number;
      mapY?: number;
      label?: string | null;
    }) => {
      const values: Partial<typeof campgroundAmenities.$inferInsert> = {};
      if (changes.mapX !== undefined || changes.mapY !== undefined) {
        Object.assign(values, parseMapPoint(changes.mapX, changes.mapY));
      }
      if (changes.label !== undefined) {
        const label = String(changes.label ?? "").trim();
        if (label.length > 60) throw new UserError("That name is too long");
        values.label = label || null;
      }
      if (Object.keys(values).length === 0) {
        throw new UserError("Nothing to change");
      }
      const [amenity] = await db
        .update(campgroundAmenities)
        .set(values)
        .where(eq(campgroundAmenities.id, String(id)))
        .returning();
      if (!amenity) throw new UserError("Amenity not found");
      revalidateMaps();
      return amenity;
    },
  ),
);

export const deleteAmenity = adminAction(
  withUserErrors(async (id: string) => {
    const [amenity] = await db
      .delete(campgroundAmenities)
      .where(eq(campgroundAmenities.id, String(id)))
      .returning();
    if (!amenity) throw new UserError("Amenity not found");
    revalidateMaps();
    return amenity;
  }),
);
