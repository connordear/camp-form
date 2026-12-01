"use client";

import { MinusIcon, PlusIcon, ScanIcon, TentIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AMENITY_ICONS } from "@/components/campground/amenity-icons";
import { FeatureIcons } from "@/components/campground/feature-icons";
import { AMENITY_LABELS, amenityName } from "@/lib/campground/amenities";
import {
  type Crop,
  cropToPoints,
  FULL_CROP,
  zoomCrop,
} from "@/lib/campground/map-layout";
import { formatCents } from "@/lib/campground/money";
import { siteMarkerLabel } from "@/lib/campground/site-names";
import type {
  AmenityKind,
  CampsiteFeature,
  CampsiteKind,
} from "@/lib/data/schema";
import { CAMPSITE_FEATURE_LABELS } from "@/lib/types/campground-schemas";
import { cn } from "@/lib/utils";

/** The illustrated background. Swap the file to change the drawing. */
export const MAP_IMAGE = "/campground/map.svg";
/** Width and height of the drawing's viewBox. Markers are placed by percent. */
const MAP_WIDTH = 1289;
const MAP_HEIGHT = 623;

export type MapSite = {
  id: string;
  name: string;
  features: readonly CampsiteFeature[];
  /** An area (the tent area) gets a tent marker instead of a label. */
  kind?: CampsiteKind;
  mapX: number | null;
  mapY: number | null;
  /** Cents per night. Spoken in the marker's name when given. */
  nightlyRate?: number;
};

/** A shared facility: washroom, showers, picnic area and so on. */
export type MapAmenity = {
  id: string;
  kind: AmenityKind;
  label: string | null;
  mapX: number;
  mapY: number;
};

// Square and blue, so facilities never read as a bookable site.
const AMENITY_STYLE = "rounded-md bg-sky-700 text-white border-white";

/** Zoom limits for a pannable map, relative to the sites view. */
const MAX_ZOOM = 4;
/**
 * How far the "sites" view zooms in past the markers' bounding box (with its
 * margin). Larger draws the map bigger behind the same-size markers, so they
 * sit further apart; too large and the outermost markers leave the frame.
 */
const SITES_ZOOM = 1.3;
const ZOOM_STEP = 1.5;

/** Neutral before dates are picked; available or not once they are. */
export type MarkerState = "neutral" | "available" | "unavailable";

const STATE_WORDS: Record<MarkerState, string | null> = {
  neutral: null,
  available: "available",
  unavailable: "not available",
};

// The drawing has its own light background in both themes, so markers use
// fixed colours rather than theme tokens.
const STATE_STYLES: Record<MarkerState, string> = {
  neutral: "bg-white text-[#082616] border-[#082616]",
  available: "bg-[#15803d] text-white border-white",
  unavailable:
    "bg-stone-300 text-stone-600 border-stone-500 line-through decoration-2",
};

/** Diagonal hatching, so unavailable never relies on colour alone. */
const UNAVAILABLE_HATCH = {
  backgroundImage:
    "repeating-linear-gradient(135deg, rgb(0 0 0 / 0.12) 0 3px, transparent 3px 6px)",
};

export function markerAccessibleName(
  site: MapSite,
  state: MarkerState,
  note?: string,
): string {
  const parts = [site.name];
  if (site.nightlyRate !== undefined)
    parts.push(`${formatCents(site.nightlyRate)} a night`);
  parts.push(
    ...site.features.map((f) => CAMPSITE_FEATURE_LABELS[f].toLowerCase()),
  );
  const word = STATE_WORDS[state];
  if (word) parts.push(word);
  if (note) parts.push(note);
  return parts.join(", ");
}

const isPlaced = (s: MapSite): s is MapSite & { mapX: number; mapY: number } =>
  s.mapX !== null && s.mapY !== null;

interface SiteMapProps {
  sites: MapSite[];
  /** Facilities drawn under the sites, named on hover. */
  amenities?: MapAmenity[];
  /**
   * Admin placement: makes amenity markers selectable. They share
   * `selectedId`, `fadedIds` and `onNudge` with the sites.
   */
  onAmenitySelect?: (id: string) => void;
  /** Marker state per site id. Missing means neutral. */
  states?: Record<string, MarkerState>;
  selectedId?: string | null;
  /** Highlighted from elsewhere, e.g. hovering the site's row in a list. */
  highlightedId?: string | null;
  /** Without it, markers are not interactive (a "where is it" map). */
  onSelect?: (id: string) => void;
  /** Hovering or focusing a marker, so a list can highlight its row. */
  onHover?: (id: string | null) => void;
  /** Markers drawn but not clickable, e.g. booked sites. */
  disabledIds?: ReadonlySet<string>;
  /** Sites drawn faintly, for reference. */
  fadedIds?: ReadonlySet<string>;
  /** Added to a faded marker's name, e.g. "doesn't match your filters". */
  fadedNote?: string;
  /**
   * "all" shows the whole drawing (it scrolls sideways on phones). "sites"
   * zooms to the area around the markers so it fits any width.
   */
  fit?: "all" | "sites";
  /** Show the site's name and features beside the hovered marker. */
  tooltip?: boolean;
  /**
   * Name the hovered amenity beside it. On by default, since amenities have
   * nothing else to name them; off for admin placement.
   */
  amenityTooltip?: boolean;
  /** Escape, or a click on the map away from the markers. */
  onDismiss?: () => void;
  /** Drawn over the map, e.g. a hint to pick dates. */
  overlay?: ReactNode;
  /** Admin placement: a click on the map, in percent from left and top. */
  onMapClick?: (x: number, y: number) => void;
  /** Admin placement: arrow keys on the selected marker. */
  onNudge?: (id: string, dx: number, dy: number) => void;
  /**
   * Admin placement: a marker dragged and dropped, in percent from left and
   * top. Only markers that can be selected can be dragged.
   */
  onMove?: (id: string, x: number, y: number) => void;
  /** Describes the map for screen readers. */
  label: string;
  legend?: boolean;
  className?: string;
}

/**
 * The campground drawing with a marker per placed site. Markers sit at
 * `mapX`/`mapY` percent of the drawing, so it scales to any width. Sites
 * that have not been placed are left off.
 */
export function SiteMap({
  sites,
  amenities = [],
  onAmenitySelect,
  states = {},
  selectedId = null,
  highlightedId = null,
  onSelect,
  onHover,
  disabledIds,
  fadedIds,
  fadedNote,
  fit = "all",
  tooltip = true,
  amenityTooltip = true,
  onDismiss,
  overlay,
  onMapClick,
  onNudge,
  onMove,
  label,
  legend = false,
  className,
}: SiteMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const placed = sites.filter(isPlaced);
  const scroller = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);

  // "sites" zooms so the sites fill the view; the rest of the drawing
  // (amenities included) is still there to scroll or drag to.
  const crop: Crop =
    fit === "sites"
      ? zoomCrop(
          cropToPoints(placed.map((s) => ({ x: s.mapX, y: s.mapY }))),
          SITES_ZOOM,
        )
      : FULL_CROP;
  const viewAspect = `${crop.width * MAP_WIDTH} / ${crop.height * MAP_HEIGHT}`;
  const pannable = fit === "sites" && crop !== FULL_CROP;
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    moved: boolean;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  // Zoom is relative to the sites view: 1 shows the sites, less shows more
  // of the camp (down to the whole drawing), more shows detail.
  const [zoom, setZoom] = useState(1);
  const minZoom = Math.max(crop.width, crop.height) / 100;
  // The drawing point to keep still across a zoom: a fraction of the
  // drawing, and where it sits in the view in pixels.
  const zoomAnchor = useRef<{
    fx: number;
    fy: number;
    ox: number;
    oy: number;
  } | null>(null);

  const zoomTo = (next: number, at?: { ox: number; oy: number }) => {
    const el = scroller.current;
    const clamped = Math.min(MAX_ZOOM, Math.max(minZoom, next));
    if (!el || clamped === zoom) return;
    const ox = at?.ox ?? el.clientWidth / 2;
    const oy = at?.oy ?? el.clientHeight / 2;
    zoomAnchor.current = {
      fx: (el.scrollLeft + ox) / el.scrollWidth,
      fy: (el.scrollTop + oy) / el.scrollHeight,
      ox,
      oy,
    };
    setZoom(clamped);
  };

  const resetZoom = () => {
    const el = scroller.current;
    if (!el) return;
    zoomAnchor.current = {
      fx: (crop.x + crop.width / 2) / 100,
      fy: (crop.y + crop.height / 2) / 100,
      ox: el.clientWidth / 2,
      oy: el.clientHeight / 2,
    };
    // Re-centre even when already at 1.
    if (zoom === 1) {
      el.scrollLeft = (crop.x / 100) * el.scrollWidth;
      el.scrollTop = (crop.y / 100) * el.scrollHeight;
      zoomAnchor.current = null;
    } else setZoom(1);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after the zoomed drawing has its new size
  useLayoutEffect(() => {
    const el = scroller.current;
    const a = zoomAnchor.current;
    if (!el || !a) return;
    el.scrollLeft = a.fx * el.scrollWidth - a.ox;
    el.scrollTop = a.fy * el.scrollHeight - a.oy;
    zoomAnchor.current = null;
  }, [zoom]);

  // Ctrl + wheel (and trackpad pinch, which arrives as one) zooms around
  // the pointer instead of zooming the page. Needs a non-passive listener.
  const zoomToRef = useRef(zoomTo);
  zoomToRef.current = zoomTo;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const el = scroller.current;
    if (!el || !pannable) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomToRef.current(zoomRef.current * Math.exp(-e.deltaY * 0.01), {
        ox: e.clientX - rect.left,
        oy: e.clientY - rect.top,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [pannable]);

  const selected = placed.find((s) => s.id === selectedId);
  const tooltipId = tooltip ? (hoveredId ?? highlightedId ?? selectedId) : null;
  const tooltipSite = placed.find((s) => s.id === tooltipId);
  const tooltipAmenity =
    tooltipSite || !amenityTooltip
      ? undefined
      : amenities.find(
          (a) => a.id === (hoveredId ?? (onAmenitySelect ? selectedId : null)),
        );
  const tooltipItem = tooltipSite ?? tooltipAmenity;
  const amenityKinds = [...new Set(amenities.map((a) => a.kind))];

  // On a narrow screen the whole drawing scrolls sideways. Start with the
  // selected site, or the middle of all the markers, in view.
  const focusX = (() => {
    if (fit !== "all") return null;
    if (selected) return selected.mapX;
    const xs = placed.map((s) => s.mapX);
    return xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : null;
  })();
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on first render, so it never fights the guest's own scrolling
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (pannable) {
      // Open on the sites.
      el.scrollLeft = (crop.x / 100) * el.scrollWidth;
      el.scrollTop = (crop.y / 100) * el.scrollHeight;
      return;
    }
    if (focusX === null || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = (focusX / 100) * el.scrollWidth - el.clientWidth / 2;
  }, []);

  // Mouse drag pans the zoomed map (touch scrolls it natively). A drag that
  // moved is not also a click.
  const panHandlers = pannable
    ? {
        onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
          const el = scroller.current;
          if (!el || e.pointerType !== "mouse" || e.button !== 0) return;
          if ((e.target as HTMLElement).closest("[data-marker]")) return;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            left: el.scrollLeft,
            top: el.scrollTop,
            moved: false,
          };
        },
        onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
          const d = drag.current;
          const el = scroller.current;
          if (!d || !el) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 4) return;
          if (!d.moved) {
            d.moved = true;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          el.scrollLeft = d.left - dx;
          el.scrollTop = d.top - dy;
        },
        onPointerUp: () => {
          setDragging(false);
          // Cleared after the click that follows this pointerup.
          setTimeout(() => {
            drag.current = null;
          });
        },
        onClickCapture: (e: MouseEvent<HTMLDivElement>) => {
          if (drag.current?.moved) e.stopPropagation();
        },
      }
    : {};

  const handleMapClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Clicks on a marker select it.
    if (target.closest("[data-marker]")) return;
    if (onMapClick && plane.current) {
      const rect = plane.current.getBoundingClientRect();
      onMapClick(
        ((e.clientX - rect.left) / rect.width) * 100,
        ((e.clientY - rect.top) / rect.height) * 100,
      );
      return;
    }
    onDismiss?.();
  };

  // Dragging a marker: it follows the pointer, and is saved once on drop.
  // A press that hardly moved stays a plain click.
  const markerDrag = useRef<{
    id: string;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const [dragged, setDragged] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const toPercent = (clientX: number, clientY: number) => {
    const rect = plane.current?.getBoundingClientRect();
    if (!rect) return null;
    const clamp = (v: number) => Math.min(100, Math.max(0, v));
    return {
      x: clamp(((clientX - rect.left) / rect.width) * 100),
      y: clamp(((clientY - rect.top) / rect.height) * 100),
    };
  };
  const dragHandlers = (id: string, select: () => void) =>
    onMove
      ? {
          onPointerDown: (e: PointerEvent<HTMLElement>) => {
            if (e.button !== 0) return;
            markerDrag.current = {
              id,
              x: e.clientX,
              y: e.clientY,
              moved: false,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e: PointerEvent<HTMLElement>) => {
            const d = markerDrag.current;
            if (!d || d.id !== id) return;
            if (!d.moved) {
              if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
              d.moved = true;
              select();
            }
            const at = toPercent(e.clientX, e.clientY);
            if (at) setDragged({ id, ...at });
          },
          onPointerUp: (e: PointerEvent<HTMLElement>) => {
            const d = markerDrag.current;
            if (!d || d.id !== id) return;
            const at = d.moved ? toPercent(e.clientX, e.clientY) : null;
            if (at) onMove(id, at.x, at.y);
            setDragged(null);
            // Cleared after the click that follows this pointerup.
            setTimeout(() => {
              markerDrag.current = null;
            });
          },
          onPointerCancel: () => {
            markerDrag.current = null;
            setDragged(null);
          },
          onClickCapture: (e: MouseEvent<HTMLElement>) => {
            if (markerDrag.current?.moved) e.stopPropagation();
          },
        }
      : {};
  const positionOf = (item: { id: string; mapX: number; mapY: number }) =>
    dragged?.id === item.id
      ? { left: `${dragged.x}%`, top: `${dragged.y}%` }
      : { left: `${item.mapX}%`, top: `${item.mapY}%` };
  const draggable = onMove
    ? "touch-none cursor-grab active:cursor-grabbing"
    : "cursor-pointer";

  const handleKeyDown = (e: KeyboardEvent, id: string) => {
    if (!onNudge) return;
    const step = e.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    onNudge(id, ...move);
  };

  const hover = (id: string | null) => {
    setHoveredId(id);
    onHover?.(id);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape clears the selection; the markers hold the focus
    <div
      className={cn("space-y-2", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && selectedId && onDismiss) {
          e.stopPropagation();
          onDismiss();
        }
      }}
    >
      <div
        className="relative overflow-hidden rounded-lg border"
        style={pannable ? { aspectRatio: viewAspect } : undefined}
      >
        <div
          ref={scroller}
          className={cn(
            pannable
              ? "absolute inset-0 overflow-auto overscroll-contain [scrollbar-width:thin]"
              : // The whole drawing keeps a usable size and scrolls sideways.
                "overflow-x-auto",
            pannable &&
              (dragging ? "cursor-grabbing select-none" : "cursor-grab"),
          )}
          {...panHandlers}
        >
          {/* biome-ignore lint/a11y/noStaticElementInteractions: placing by click is a pointer shortcut; markers also move with the arrow keys */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above; Escape clears the selection */}
          <div
            ref={plane}
            className={cn(
              "relative",
              // Wide enough that the 13 markers along the loop don't overlap.
              fit === "all" && "min-w-[820px]",
              onMapClick && "cursor-crosshair",
            )}
            style={{
              aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}`,
              width: `${(100 / crop.width) * zoom * 100}%`,
            }}
            onClick={handleMapClick}
          >
            {/* biome-ignore lint/performance/noImgElement: a static SVG; next/image adds nothing here */}
            <img
              src={MAP_IMAGE}
              alt={label}
              className="absolute inset-0 size-full select-none"
              draggable={false}
            />
            {amenities.map((amenity) => {
              const Icon = AMENITY_ICONS[amenity.kind];
              const name = amenityName(amenity);
              const isSelected = amenity.id === selectedId;
              const shape = cn(
                "absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center border-2 shadow-md transition-[transform,opacity]",
                AMENITY_STYLE,
                isSelected && "z-20 scale-110 ring-4 ring-amber-400",
                amenity.id === hoveredId && "scale-110",
                fadedIds?.has(amenity.id) && "opacity-35 shadow-none",
              );
              const style = positionOf(amenity);
              const pointer = {
                onMouseEnter: () => setHoveredId(amenity.id),
                onMouseLeave: () => setHoveredId(null),
              };
              const icon = <Icon key="icon" className="size-4" aria-hidden />;
              return onAmenitySelect ? (
                <button
                  key={amenity.id}
                  type="button"
                  data-marker
                  className={cn(
                    shape,
                    draggable,
                    dragged?.id === amenity.id && "z-30 transition-none",
                    "hover:scale-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-500",
                  )}
                  style={style}
                  aria-label={name}
                  aria-pressed={isSelected}
                  onClick={() => onAmenitySelect(amenity.id)}
                  {...dragHandlers(amenity.id, () =>
                    onAmenitySelect(amenity.id),
                  )}
                  onKeyDown={(e) => handleKeyDown(e, amenity.id)}
                  onFocus={() => setHoveredId(amenity.id)}
                  onBlur={() => setHoveredId(null)}
                  {...pointer}
                >
                  {icon}
                </button>
              ) : (
                // No data-marker: a click here still places a site, or
                // dismisses the selection, as a click on the map would.
                <span
                  key={amenity.id}
                  className={shape}
                  style={style}
                  role="img"
                  aria-label={name}
                  {...pointer}
                >
                  {icon}
                </span>
              );
            })}
            {placed.map((site) => {
              const state = states[site.id] ?? "neutral";
              const isSelected = site.id === selectedId;
              const isFaded = fadedIds?.has(site.id) ?? false;
              const isHighlighted =
                !isSelected &&
                (site.id === highlightedId || site.id === hoveredId);
              const name = markerAccessibleName(
                site,
                state,
                isFaded ? fadedNote : undefined,
              );
              const shape = cn(
                "absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold shadow-md transition-[transform,opacity]",
                STATE_STYLES[state],
                state === "unavailable" && "opacity-85",
                isSelected && "z-20 scale-110 ring-4 ring-amber-400",
                isHighlighted && "z-10 scale-110 ring-4 ring-amber-300/80",
                isFaded && "opacity-35 shadow-none",
                site.kind === "area" && "size-10",
              );
              const style = {
                ...positionOf(site),
                ...(state === "unavailable" ? UNAVAILABLE_HATCH : {}),
              };
              const text =
                site.kind === "area" ? (
                  <TentIcon key="tent" className="size-5" aria-hidden />
                ) : (
                  siteMarkerLabel(site.name)
                );
              const pointer = {
                onMouseEnter: () => hover(site.id),
                onMouseLeave: () => hover(null),
              };

              return onSelect && !disabledIds?.has(site.id) ? (
                <button
                  key={site.id}
                  type="button"
                  data-marker
                  className={cn(
                    shape,
                    draggable,
                    dragged?.id === site.id && "z-30 transition-none",
                    "hover:scale-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-500",
                  )}
                  style={style}
                  aria-label={name}
                  aria-pressed={isSelected}
                  onClick={() => onSelect(site.id)}
                  {...dragHandlers(site.id, () => onSelect(site.id))}
                  onKeyDown={(e) => handleKeyDown(e, site.id)}
                  onFocus={() => hover(site.id)}
                  onBlur={() => hover(null)}
                  {...pointer}
                >
                  {text}
                </button>
              ) : (
                <span
                  key={site.id}
                  data-marker
                  className={shape}
                  style={style}
                  role="img"
                  aria-label={
                    isSelected && !onSelect ? `${name} (this booking)` : name
                  }
                  {...(onSelect ? pointer : {})}
                >
                  {text}
                </span>
              );
            })}

            {tooltipItem && (
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute z-30 w-max max-w-56 -translate-x-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-md",
                  tooltipItem.mapY > 25
                    ? "-translate-y-[calc(100%+22px)]"
                    : "translate-y-[22px]",
                )}
                style={{
                  left: `${tooltipItem.mapX}%`,
                  top: `${tooltipItem.mapY}%`,
                }}
              >
                <p className="text-sm font-medium">
                  {tooltipSite?.name ??
                    (tooltipAmenity && amenityName(tooltipAmenity))}
                </p>
                {tooltipSite && tooltipSite.features.length > 0 && (
                  <FeatureIcons
                    features={tooltipSite.features}
                    variant="compact"
                    className="mt-1"
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {overlay}

        {pannable && (
          <div className="absolute right-2 bottom-2 z-30 flex flex-col overflow-hidden rounded-md border border-[#082616]/30 bg-white text-[#082616] shadow-md">
            {[
              {
                label: "Zoom in",
                Icon: PlusIcon,
                onClick: () => zoomTo(zoom * ZOOM_STEP),
                disabled: zoom >= MAX_ZOOM,
              },
              {
                label: "Zoom out",
                Icon: MinusIcon,
                onClick: () => zoomTo(zoom / ZOOM_STEP),
                disabled: zoom <= minZoom,
              },
              {
                label: "Back to the sites",
                Icon: ScanIcon,
                onClick: resetZoom,
                disabled: false,
              },
            ].map(({ label: name, Icon, onClick, disabled }) => (
              <button
                key={name}
                type="button"
                title={name}
                aria-label={name}
                disabled={disabled}
                onClick={onClick}
                className="flex size-8 items-center justify-center border-[#082616]/15 not-last:border-b hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-inset disabled:opacity-35 disabled:hover:bg-white"
              >
                <Icon className="size-4" aria-hidden />
              </button>
            ))}
          </div>
        )}
      </div>

      {(legend || amenityKinds.length > 0) && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {amenityKinds.map((kind) => {
            const Icon = AMENITY_ICONS[kind];
            return (
              <li key={kind} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "flex size-4 items-center justify-center border",
                    AMENITY_STYLE,
                  )}
                >
                  <Icon className="size-3" aria-hidden />
                </span>
                {AMENITY_LABELS[kind]}
              </li>
            );
          })}
          {legend && (
            <>
              <li className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-3.5 rounded-full border-2",
                    STATE_STYLES.available,
                  )}
                />
                Available
              </li>
              <li className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-3.5 rounded-full border-2",
                    STATE_STYLES.unavailable,
                  )}
                  style={UNAVAILABLE_HATCH}
                />
                Not available
              </li>
              <li className="flex items-center gap-1.5">
                <span className="size-3.5 rounded-full border-2 border-[#082616] bg-white ring-2 ring-amber-400" />
                Selected
              </li>
              {fadedIds && fadedIds.size > 0 && fadedNote && (
                <li className="flex items-center gap-1.5">
                  <span className="size-3.5 rounded-full border-2 border-[#082616] bg-white opacity-35" />
                  {fadedNote[0].toUpperCase() + fadedNote.slice(1)}
                </li>
              )}
            </>
          )}
        </ul>
      )}
    </div>
  );
}
