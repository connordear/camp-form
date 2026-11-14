import { getRegistrationContext } from "@/lib/services/registration-context";
import { NoCampersYet } from "../no-campers-yet";
import { getAddresses, getCampers } from "./actions";
import CamperForm from "./form";

export default async function CamperPage() {
  const [{ year, attendingCamperIds }, campers, addresses] = await Promise.all([
    getRegistrationContext(),
    getCampers(),
    getAddresses(),
  ]);
  // The wizard layout redirects when no year is open.
  if (year === null) return null;

  const attending = (campers ?? []).filter((c) =>
    attendingCamperIds.includes(c.id),
  );
  if (attending.length === 0) return <NoCampersYet year={year} />;

  return <CamperForm campers={attending} addresses={addresses} />;
}
