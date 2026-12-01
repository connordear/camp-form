import type { AmenityKind } from "@/lib/data/schema";

export const AMENITY_LABELS: Record<AmenityKind, string> = {
  washroom: "Washroom",
  showers: "Showers",
  picnic: "Picnic area",
  water: "Drinking water",
  fire_pit: "Fire pit",
  garbage: "Garbage and recycling",
  parking: "Parking",
  office: "Camp office",
  beach: "Beach",
  boat_launch: "Boat launch",
};

/** The amenity's own label, or its kind's name when it has none. */
export function amenityName(a: { kind: AmenityKind; label: string | null }) {
  return a.label?.trim() || AMENITY_LABELS[a.kind];
}
