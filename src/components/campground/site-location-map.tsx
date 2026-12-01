import {
  type MapAmenity,
  type MapSite,
  SiteMap,
} from "@/components/campground/site-map";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface SiteLocationMapProps {
  sites: MapSite[];
  amenities?: MapAmenity[];
  siteId: string;
}

/** "Where is my site": the map with one site highlighted, nothing to click. */
export function SiteLocationMap({
  sites,
  amenities,
  siteId,
}: SiteLocationMapProps) {
  const site = sites.find((s) => s.id === siteId);
  if (!site || site.mapX === null || site.mapY === null) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Where it is</CardTitle>
        <CardDescription>
          {site.name} is highlighted on the campground map.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SiteMap
          sites={sites.map(({ id, name, kind, features, mapX, mapY }) => ({
            id,
            name,
            kind,
            features,
            mapX,
            mapY,
          }))}
          amenities={amenities}
          selectedId={siteId}
          label={`Campground map with ${site.name} highlighted.`}
        />
      </CardContent>
    </Card>
  );
}
