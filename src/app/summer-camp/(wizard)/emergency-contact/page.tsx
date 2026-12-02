import { getRegistrationContext } from "@/lib/services/registration-context";
import { NoCampersYet } from "../no-campers-yet";
import {
  getCampersWithEmergencyContacts,
  getEmergencyContacts,
} from "./actions";
import EmergencyContactForm from "./form";

export default async function EmergencyContactPage() {
  const [{ year, attendingCamperIds }, campers, contacts] = await Promise.all([
    getRegistrationContext(),
    getCampersWithEmergencyContacts(),
    getEmergencyContacts(),
  ]);
  // The wizard layout redirects when no year is open.
  if (year === null) return null;

  const attending = campers.filter((c) =>
    attendingCamperIds.includes(c.camper.id),
  );
  if (attending.length === 0) return <NoCampersYet year={year} />;

  // A contact can't be deleted while any camper uses it, shown or not.
  const assignedContactIds = [
    ...new Set(campers.flatMap((c) => c.emergencyContacts.map((e) => e.id))),
  ];

  return (
    <EmergencyContactForm
      campers={attending}
      allContacts={contacts}
      assignedContactIds={assignedContactIds}
    />
  );
}
