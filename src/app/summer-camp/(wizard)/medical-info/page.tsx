import { getRegistrationContext } from "@/lib/services/registration-context";
import { NoCampersYet } from "../no-campers-yet";
import { getMedicalInfo } from "./actions";
import MedicalInfoForm from "./form";

export default async function MedicalInfoPage() {
  const [{ year, attendingCamperIds }, data] = await Promise.all([
    getRegistrationContext(),
    getMedicalInfo(),
  ]);
  // The wizard layout redirects when no year is open.
  if (year === null) return null;

  const attending = data.filter((c) =>
    attendingCamperIds.includes(c.camper.id),
  );
  if (attending.length === 0) return <NoCampersYet year={year} />;

  return <MedicalInfoForm campersWithMedicalInfo={attending} year={year} />;
}
