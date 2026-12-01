import { count } from "drizzle-orm";
import { db } from "./db";
import type { CampsiteFeature } from "./schema";
import * as schema from "./schema";

// Marker positions on public/campground/map.svg (percent from left and top),
// along the outside of the east side of the loop from the north-west corner
// round to the south: Site L first, Site A last. The tent area sits inside
// the loop. Admins can move them on the Sites page.
const TRAILER_MAP_POSITIONS = [
  [65.8, 26.8],
  [67.9, 29.0],
  [71.1, 31.4],
  [75.4, 34.5],
  [79.7, 43.1],
  [78.9, 54.7],
  [76.6, 63.0],
  [73.9, 70.6],
  [71.0, 78.1],
  [67.8, 84.1],
  [64.9, 87.0],
  [62.7, 86.2],
].map(([mapX, mapY]) => ({ mapX, mapY }));
const TENT_AREA_MAP_POSITION = { mapX: 65.8, mapY: 61.0 };

// Rates are cents per night, before tax.
const TRAILER_RATE = 4200;
const TENT_RATE = 2100;
const TENT_SPOTS = 50;

const LETTERS = "ABCDEFGHIJKL".split("");

// Sites A to L along the loop, with power. A to F fit trailers under 32 ft;
// G to L fit longer ones (no set limit yet).
const SITES: Array<typeof schema.campsites.$inferInsert> = [
  {
    name: "Tent area",
    kind: "area",
    capacity: TENT_SPOTS,
    features: [] satisfies CampsiteFeature[],
    nightlyRate: TENT_RATE,
    maxOccupancy: 6,
    description: "Open field inside the loop for tents.",
    sortOrder: 0,
    ...TENT_AREA_MAP_POSITION,
  },
  ...LETTERS.map((letter, i) => ({
    name: `Site ${letter}`,
    features: ["power"] satisfies CampsiteFeature[],
    nightlyRate: TRAILER_RATE,
    maxOccupancy: 6,
    maxTrailerLength: i < 6 ? 32 : null,
    description: i < 6 ? null : "Fits longer trailers.",
    sortOrder: i + 1,
    // Positions run from L (north) to A (south).
    ...TRAILER_MAP_POSITIONS[LETTERS.length - 1 - i],
  })),
];

/**
 * Safe to run against any database, including production: creates the
 * settings row if missing (booking stays closed) and adds the sites only
 * when there are no sites yet. Never deletes anything.
 */
export async function seedCampground() {
  console.log("⛺ Seeding campground...");

  await db
    .insert(schema.campgroundSettings)
    .values({ id: "default" })
    .onConflictDoNothing();

  const [{ value: siteCount }] = await db
    .select({ value: count() })
    .from(schema.campsites);

  if (siteCount > 0) {
    console.log(`   ⏭  ${siteCount} sites already exist, leaving them alone`);
    return;
  }

  await db.insert(schema.campsites).values(SITES);
  console.log(`   ✅ Created ${SITES.length} sites`);
}

if (import.meta.main) {
  seedCampground()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Campground seeding failed:", err);
      process.exit(1);
    });
}
