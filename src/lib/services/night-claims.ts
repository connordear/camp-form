import { and, eq, inArray } from "drizzle-orm";
import { AREA_BLOCK_SLOT, assignSlots } from "@/lib/campground/capacity";
import type { db } from "@/lib/data/db";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "@/lib/data/pg-errors";
import { bookingNights, type CampsiteKind, campsites } from "@/lib/data/schema";

/** A transaction (or savepoint) from db.transaction. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ClaimSite = { id: string; kind: CampsiteKind; capacity: number };

/** Some of the nights are already booked, held or blocked. */
export class NightsTakenError extends Error {
  constructor() {
    super("Some of those nights are already taken");
    this.name = "NightsTakenError";
  }
}

/** Whether a claim failed because the nights were taken. */
export function isNightsTaken(err: unknown): boolean {
  return (
    err instanceof NightsTakenError || pgErrorCode(err) === PG_UNIQUE_VIOLATION
  );
}

/**
 * Lock sites until the transaction ends, in a fixed order so two
 * transactions never wait on each other, and return their kind and capacity
 * as they stand under the lock. Everything that writes nights (claims and
 * blocks) and anything that changes a site's kind takes this lock, so a site
 * cannot switch between a site and an area while nights are being written.
 */
export async function lockSites(
  tx: Tx,
  siteIds: string[],
): Promise<ClaimSite[]> {
  if (siteIds.length === 0) return [];
  return (
    tx
      .select({
        id: campsites.id,
        kind: campsites.kind,
        capacity: campsites.capacity,
      })
      .from(campsites)
      .where(inArray(campsites.id, siteIds))
      .orderBy(campsites.id)
      // Not "update": inserting a booking takes a key-share lock on its site
      // (the foreign key), which "update" would wait on and deadlock.
      .for("no key update")
  );
}

/**
 * Give a booking its nights on a site or area. Throws NightsTakenError (or a
 * unique violation) when any night is taken; callers check isNightsTaken.
 *
 * On a site the (site, night, slot) key alone refuses a taken night. On an
 * area, the site lock serialises claims, and each night gets the lowest
 * spot that is free. The kind and capacity come from the locked row, not
 * from `site`, which the caller may have read before an admin changed it.
 */
export async function claimNights(
  tx: Tx,
  { id: siteId }: Pick<ClaimSite, "id">,
  nights: string[],
  booking: { id: string; price: number },
) {
  const [site] = await lockSites(tx, [siteId]);
  if (!site) throw new Error(`Site ${siteId} not found`);
  let slots: Map<string, number> | null = null;
  if (site.kind === "area") {
    const rows = await tx
      .select({
        night: bookingNights.night,
        slot: bookingNights.slot,
        bookingId: bookingNights.bookingId,
      })
      .from(bookingNights)
      .where(
        and(
          eq(bookingNights.siteId, site.id),
          inArray(bookingNights.night, nights),
        ),
      );
    slots = assignSlots(nights, rows, site.capacity);
    if (!slots) throw new NightsTakenError();
  }
  await tx.insert(bookingNights).values(
    nights.map((night) => ({
      siteId: site.id,
      night,
      slot: slots?.get(night) ?? 0,
      bookingId: booking.id,
      price: booking.price,
    })),
  );
}

/** The slot an admin block takes: the only spot on a site, beside the spots on an area. */
export function blockSlot(kind: CampsiteKind): number {
  return kind === "area" ? AREA_BLOCK_SLOT : 0;
}
