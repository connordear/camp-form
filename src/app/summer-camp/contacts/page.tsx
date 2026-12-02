import type { Metadata } from "next";
import {
  getCampersWithEmergencyContacts,
  getEmergencyContacts,
} from "../(wizard)/emergency-contact/actions";
import { ContactList } from "./contact-list";

export const metadata: Metadata = { title: "Contacts" };

/**
 * The Contacts tab: the family's emergency contacts. Choosing who is listed
 * for each camper happens in the registration flow.
 */
export default async function ContactsPage() {
  const [campers, contacts] = await Promise.all([
    getCampersWithEmergencyContacts(),
    getEmergencyContacts(),
  ]);

  const listedFor: Record<string, string[]> = {};
  for (const { camper, emergencyContacts } of campers) {
    for (const contact of emergencyContacts) {
      listedFor[contact.id] = [
        ...(listedFor[contact.id] ?? []),
        camper.firstName,
      ];
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <ContactList contacts={contacts} listedFor={listedFor} />
    </div>
  );
}
