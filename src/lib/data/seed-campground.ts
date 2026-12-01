import { count } from "drizzle-orm";
import { db } from "./db";
import type { CampsiteFeature } from "./schema";
import * as schema from "./schema";

// Marker positions on public/campground/map.svg (percent from left and top),
// along the outside of the east side of the loop from Site A in the south
// round to Site L in the north. The tent area sits inside the loop. Admins
// can move them on the Sites page.
const TRAILER_MAP_POSITIONS = [
  [69.7, 81.1], // A
  [71.2, 78.4],
  [72.5, 75.4],
  [73.9, 72.4],
  [75.0, 69.0],
  [75.9, 65.6],
  [76.7, 62.3],
  [77.7, 58.7],
  [78.7, 54.9],
  [79.5, 50.6],
  [79.9, 46.4],
  [79.4, 41.8], // L
].map(([mapX, mapY]) => ({ mapX, mapY }));
const TENT_AREA_MAP_POSITION = { mapX: 74.2, mapY: 49.0 };

// Shared facilities shown on the map, positioned the same way.
const AMENITIES: Array<typeof schema.campgroundAmenities.$inferInsert> = [
  { kind: "washroom", mapX: 82.1, mapY: 79.1 },
  { kind: "showers", mapX: 58.3, mapY: 52.8 },
  { kind: "garbage", mapX: 66.0, mapY: 53.3 },
  { kind: "water", mapX: 83.7, mapY: 83.2 },
];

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
    ...TRAILER_MAP_POSITIONS[i],
  })),
];

/**
 * Safe to run against any database, including production: creates the
 * settings row if missing (booking stays closed), adds the sites only when
 * there are no sites yet, and the amenities only when there are none yet.
 * Never deletes anything.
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
  } else {
    await db.insert(schema.campsites).values(SITES);
    console.log(`   ✅ Created ${SITES.length} sites`);
  }

  const [{ value: amenityCount }] = await db
    .select({ value: count() })
    .from(schema.campgroundAmenities);

  if (amenityCount > 0) {
    console.log(
      `   ⏭  ${amenityCount} amenities already exist, leaving them alone`,
    );
  } else {
    await db.insert(schema.campgroundAmenities).values(AMENITIES);
    console.log(`   ✅ Created ${AMENITIES.length} amenities`);
  }
}

if (import.meta.main) {
  seedCampground()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Campground seeding failed:", err);
      process.exit(1);
    });
}
