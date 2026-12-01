"use client";

import { MapPinOffIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { type MapAmenity, SiteMap } from "@/components/campground/site-map";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { clampMapPercent } from "@/lib/campground/site-names";
import type { Campsite } from "@/lib/services/campground-service";
import { cn } from "@/lib/utils";
import { setSiteMapPosition } from "../actions";

type Position = { mapX: number | null; mapY: number | null };

/**
 * Place sites on the map: pick a site not yet on it, then click where it
 * is. Drag a marker to move it; arrow keys nudge the selected marker (Shift
 * for bigger steps). A click on the map away from the markers otherwise
 * clears the selection. Each change saves straight away.
 */
export function MapPlacement({
  sites,
  amenities,
}: {
  sites: Campsite[];
  /** Shown faintly for reference. */
  amenities: MapAmenity[];
}) {
  const [positions, setPositions] = useState<Record<string, Position>>(() =>
    Object.fromEntries(
      sites.map((s) => [s.id, { mapX: s.mapX, mapY: s.mapY }]),
    ),
  );
  const firstUnplaced = sites.find((s) => s.mapX === null)?.id;
  const [selectedId, setSelectedId] = useState<string | null>(
    firstUnplaced ?? null,
  );
  // Saves in order, so a fast run of nudges ends where the marker shows.
  const saving = useRef(Promise.resolve());

  const save = (id: string, pos: Position) => {
    setPositions((p) => ({ ...p, [id]: pos }));
    saving.current = saving.current.then(async () => {
      try {
        const result = await setSiteMapPosition({ id, ...pos });
        if (!result.ok) toast.error(result.error);
      } catch {
        toast.error("Could not save the map position. Please try again.");
      }
    });
  };

  const selected = sites.find((s) => s.id === selectedId);
  // Only what the map needs: the admin markers are named without the price.
  const mapSites = sites.map(({ id, name, kind, features, mapX, mapY }) => ({
    id,
    name,
    kind,
    features,
    ...(positions[id] ?? { mapX, mapY }),
  }));
  const unplacedCount = sites.filter(
    (s) => positions[s.id]?.mapX === null,
  ).length;

  // A click places a site that isn't on the map yet, then moves on to the
  // next one still to place, if any. Placed sites move by dragging, so for them a
  // click on the map just clears the selection.
  const handleMapClick = (x: number, y: number) => {
    if (!selectedId || positions[selectedId]?.mapX !== null) {
      setSelectedId(null);
      return;
    }
    save(selectedId, { mapX: clampMapPercent(x), mapY: clampMapPercent(y) });
    const next = sites.find(
      (s) => s.id !== selectedId && positions[s.id]?.mapX === null,
    );
    // With none left, the new site stays selected to fine-tune.
    if (next) setSelectedId(next.id);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Site map</CardTitle>
        <CardDescription>
          Drag a marker to move it. To add a site that isn&apos;t on the map
          yet, pick it below and click where it is. Use the arrow keys on a
          selected marker to fine-tune it (hold Shift for bigger steps). Guests
          see this map when booking.
          {unplacedCount > 0 &&
            ` ${unplacedCount} ${unplacedCount === 1 ? "site is" : "sites are"} not on the map yet.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <fieldset>
          <legend className="sr-only">Site to place</legend>
          <div className="flex flex-wrap gap-2">
            {sites.map((s) => {
              const isPlaced = positions[s.id]?.mapX !== null;
              return (
                <Button
                  key={s.id}
                  type="button"
                  size="sm"
                  variant={s.id === selectedId ? "default" : "outline"}
                  aria-pressed={s.id === selectedId}
                  className={cn(!isPlaced && "border-dashed")}
                  onClick={() => setSelectedId(s.id)}
                >
                  {s.name}
                  {!isPlaced && (
                    <span className="text-xs opacity-70">(not placed)</span>
                  )}
                </Button>
              );
            })}
          </div>
        </fieldset>

        <SiteMap
          sites={mapSites}
          amenities={amenities}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onMapClick={handleMapClick}
          tooltip={false}
          amenityTooltip={false}
          onMove={(id, x, y) =>
            save(id, { mapX: clampMapPercent(x), mapY: clampMapPercent(y) })
          }
          onNudge={(id, dx, dy) => {
            const pos = positions[id];
            if (pos?.mapX == null || pos.mapY == null) return;
            save(id, {
              mapX: clampMapPercent(pos.mapX + dx),
              mapY: clampMapPercent(pos.mapY + dy),
            });
          }}
          fadedIds={
            new Set([
              // With nothing selected, every site shows at full strength.
              ...(selectedId
                ? sites.filter((s) => s.id !== selectedId).map((s) => s.id)
                : []),
              ...amenities.map((a) => a.id),
            ])
          }
          label={
            selected && positions[selected.id]?.mapX === null
              ? `Campground map. Click to place ${selected.name}.`
              : "Campground map. Drag a site's marker to move it."
          }
        />

        {selected && positions[selected.id]?.mapX !== null && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => save(selected.id, { mapX: null, mapY: null })}
          >
            <MapPinOffIcon aria-hidden />
            Take {selected.name} off the map
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
