import { adminPage } from "@/lib/auth-helpers";
import {
  getAllSites,
  getAmenities,
  getBookingCountsBySite,
  getSiteIdsWithBlockedNights,
} from "@/lib/services/campground-service";
import { AmenityPlacement } from "./components/amenity-placement";
import { MapPlacement } from "./components/map-placement";
import { SitesList } from "./components/sites-list";

async function CampgroundSitesPage() {
  const [sites, bookingCounts, blockedSiteIds, amenities] = await Promise.all([
    getAllSites(),
    getBookingCountsBySite(),
    getSiteIdsWithBlockedNights(),
    getAmenities(),
  ]);

  return (
    <div className="space-y-6">
      <SitesList
        sites={sites}
        bookingCounts={bookingCounts}
        blockedSiteIds={blockedSiteIds}
      />
      {/* Start fresh when sites are added or removed. */}
      <MapPlacement
        key={sites.map((s) => s.id).join()}
        sites={sites}
        amenities={amenities}
      />
      <AmenityPlacement sites={sites} amenities={amenities} />
    </div>
  );
}

export default adminPage(CampgroundSitesPage);
