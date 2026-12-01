// Spots on a shared area (the tent area). Pure, no database. Unit tested.
//
// A site takes one booking a night. An area takes up to `capacity`: each
// booking night sits on a numbered spot (slot 0, 1, ...), and the
// (site, night, slot) primary key keeps two bookings off the same spot.
// A guest never sees spot numbers, and a booking may sit on different
// spots on different nights.

/** The slot an admin block takes on an area. Any block closes the night. */
export const AREA_BLOCK_SLOT = -1;

/** One taken night on a site or area, as stored in booking_nights. */
export type TakenNight = {
  night: string;
  slot: number;
  /** Null for a block. */
  bookingId: string | null;
};

export type NightUsage = { booked: number; blocked: boolean };

/** How many spots are booked, and whether it is blocked, for each night. */
export function nightUsage(rows: TakenNight[]): Map<string, NightUsage> {
  const usage = new Map<string, NightUsage>();
  for (const row of rows) {
    const u = usage.get(row.night) ?? { booked: 0, blocked: false };
    if (row.bookingId === null) u.blocked = true;
    else u.booked++;
    usage.set(row.night, u);
  }
  return usage;
}

/** Spots still free on one night. Never below zero. */
export function spotsFree(usage: NightUsage | undefined, capacity: number) {
  if (!usage) return capacity;
  if (usage.blocked) return 0;
  return Math.max(0, capacity - usage.booked);
}

/** Spots free on every one of `nights`: the fewest free on any of them. */
export function spotsFreeForStay(
  nights: string[],
  usage: Map<string, NightUsage>,
  capacity: number,
): number {
  return Math.min(
    capacity,
    ...nights.map((night) => spotsFree(usage.get(night), capacity)),
  );
}

/**
 * The lowest free spot on each night for a new booking, or null when any
 * night is blocked or full. `rows` are what is already on those nights.
 */
export function assignSlots(
  nights: string[],
  rows: TakenNight[],
  capacity: number,
): Map<string, number> | null {
  const usage = nightUsage(rows);
  const slots = new Map<string, number>();
  for (const night of nights) {
    if (spotsFree(usage.get(night), capacity) === 0) return null;
    const used = new Set(
      rows.filter((r) => r.night === night).map((r) => r.slot),
    );
    let slot = 0;
    while (used.has(slot)) slot++;
    slots.set(night, slot);
  }
  return slots;
}
