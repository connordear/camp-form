import { getUpcomingCampYear } from "@/lib/services/home-service";
import { getRegistrations } from "./actions";
import CampForm from "./form";

export default async function CampPage() {
  // Only the upcoming year's registrations can still be edited.
  const year = await getUpcomingCampYear();
  const registrations = year === null ? [] : await getRegistrations(year);

  return <CampForm registrations={registrations} />;
}
