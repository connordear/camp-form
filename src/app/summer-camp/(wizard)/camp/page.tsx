import { getRegistrationContext } from "@/lib/services/registration-context";
import { NoCampersYet } from "../no-campers-yet";
import { getRegistrations } from "./actions";
import CampForm from "./form";

export default async function CampPage() {
  const { year } = await getRegistrationContext();
  // The wizard layout redirects when no year is open.
  if (year === null) return null;

  const registrations = await getRegistrations(year);
  if (registrations.length === 0) return <NoCampersYet year={year} />;

  return <CampForm registrations={registrations} />;
}
