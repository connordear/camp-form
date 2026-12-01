"use client";

import { Trash2Icon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { AMENITY_ICONS } from "@/components/campground/amenity-icons";
import { type MapSite, SiteMap } from "@/components/campground/site-map";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AMENITY_LABELS, amenityName } from "@/lib/campground/amenities";
import { clampMapPercent } from "@/lib/campground/site-names";
import { AMENITY_KINDS, type AmenityKind } from "@/lib/data/schema";
import type {
  CampgroundAmenity,
  Campsite,
} from "@/lib/services/campground-service";
import { createAmenity, deleteAmenity, updateAmenity } from "../actions";

type Amenity = Pick<
  CampgroundAmenity,
  "id" | "kind" | "label" | "mapX" | "mapY"
>;

/**
 * Put washrooms, showers, picnic areas and the like on the map. Pick a kind,
 * then click the map to add one. Drag a marker to move it, or select it and
 * use the arrow keys; a click on the map away from the markers clears the
 * selection. Each change saves straight away.
 */
export function AmenityPlacement({
  sites,
  amenities: initial,
}: {
  sites: Campsite[];
  amenities: CampgroundAmenity[];
}) {
  const [amenities, setAmenities] = useState<Amenity[]>(initial);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState<AmenityKind | null>(null);
  const labelId = useId();
  // Saves in order, so a fast run of nudges ends where the marker shows.
  const saving = useRef(Promise.resolve());

  const selected = amenities.find((a) => a.id === selectedId);

  const patch = (id: string, change: Partial<Amenity>) => {
    setAmenities((list) =>
      list.map((a) => (a.id === id ? { ...a, ...change } : a)),
    );
    saving.current = saving.current.then(async () => {
      try {
        const result = await updateAmenity({ id, ...change });
        if (!result.ok) toast.error(result.error);
      } catch {
        toast.error("Could not save the change. Please try again.");
      }
    });
  };

  const add = async (kind: AmenityKind, mapX: number, mapY: number) => {
    setAdding(null);
    try {
      const result = await createAmenity({ kind, mapX, mapY });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setAmenities((list) => [...list, result.data]);
      setSelectedId(result.data.id);
    } catch {
      toast.error("Could not add it. Please try again.");
    }
  };

  const remove = async (amenity: Amenity) => {
    setAmenities((list) => list.filter((a) => a.id !== amenity.id));
    setSelectedId(null);
    try {
      const result = await deleteAmenity(amenity.id);
      if (!result.ok) {
        toast.error(result.error);
        setAmenities((list) => [...list, amenity]);
      }
    } catch {
      toast.error("Could not remove it. Please try again.");
      setAmenities((list) => [...list, amenity]);
    }
  };

  const handleMapClick = (x: number, y: number) => {
    const point = { mapX: clampMapPercent(x), mapY: clampMapPercent(y) };
    // Placed amenities move by dragging, so otherwise a click on the map
    // just clears the selection.
    if (adding) void add(adding, point.mapX, point.mapY);
    else setSelectedId(null);
  };

  // Sites are shown faintly for reference and can't be picked here.
  const mapSites: MapSite[] = sites.map(
    ({ id, name, kind, features, mapX, mapY }) => ({
      id,
      name,
      kind,
      features,
      mapX,
      mapY,
    }),
  );
  const faded = new Set([
    ...sites.map((s) => s.id),
    // With nothing selected, every amenity shows at full strength.
    ...(selectedId
      ? amenities.filter((a) => a.id !== selectedId).map((a) => a.id)
      : []),
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Amenities</CardTitle>
        <CardDescription>
          Show guests where the washrooms, showers, picnic area and other
          facilities are. Pick one below, then click the map to add it. Drag a
          marker to move it, or select it and use the arrow keys to fine-tune it
          (hold Shift for bigger steps).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Add to the map</legend>
          <div className="flex flex-wrap gap-2">
            {AMENITY_KINDS.map((kind) => {
              const Icon = AMENITY_ICONS[kind];
              return (
                <Button
                  key={kind}
                  type="button"
                  size="sm"
                  variant={adding === kind ? "default" : "outline"}
                  aria-pressed={adding === kind}
                  onClick={() => {
                    setAdding(adding === kind ? null : kind);
                    setSelectedId(null);
                  }}
                >
                  <Icon aria-hidden />
                  {AMENITY_LABELS[kind]}
                </Button>
              );
            })}
          </div>
        </fieldset>

        <SiteMap
          sites={mapSites}
          amenities={amenities}
          selectedId={selectedId}
          onAmenitySelect={(id) => {
            setAdding(null);
            setSelectedId(id);
          }}
          onMapClick={handleMapClick}
          onMove={(id, x, y) => {
            setAdding(null);
            patch(id, { mapX: clampMapPercent(x), mapY: clampMapPercent(y) });
          }}
          onNudge={(id, dx, dy) => {
            const a = amenities.find((x) => x.id === id);
            if (!a) return;
            patch(id, {
              mapX: clampMapPercent(a.mapX + dx),
              mapY: clampMapPercent(a.mapY + dy),
            });
          }}
          fadedIds={faded}
          tooltip={false}
          amenityTooltip={false}
          label={
            adding
              ? `Campground map. Click to add a ${AMENITY_LABELS[adding].toLowerCase()}.`
              : "Campground map. Drag an amenity's marker to move it."
          }
        />

        {selected && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={labelId}>Name (optional)</Label>
              <Input
                // Fresh input per amenity, so its text never carries over.
                key={selected.id}
                id={labelId}
                className="w-64"
                maxLength={60}
                placeholder={AMENITY_LABELS[selected.kind]}
                defaultValue={selected.label ?? ""}
                onBlur={(e) => {
                  const label = e.target.value.trim() || null;
                  if (label !== selected.label) patch(selected.id, { label });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => remove(selected)}
            >
              <Trash2Icon aria-hidden />
              Remove {amenityName(selected)}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
