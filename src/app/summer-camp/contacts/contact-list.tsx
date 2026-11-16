"use client";

import { ContactIcon, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyCard } from "@/components/registration/empty-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import ContactModal from "../(wizard)/emergency-contact/contact-modal";
import { getRelationshipDisplay } from "../(wizard)/emergency-contact/field";
import type {
  EmergencyContact,
  EmergencyContactFormValues,
} from "../(wizard)/emergency-contact/schema";

type ContactListProps = {
  contacts: EmergencyContact[];
  /** For each contact, the first names of the campers it's listed for. */
  listedFor: Record<string, string[]>;
};

const toFormValues = (c: EmergencyContact): EmergencyContactFormValues => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  email: c.email ?? "",
  relationship: c.relationship,
  relationshipOther: c.relationshipOther ?? "",
});

/**
 * The family's emergency contacts, to add, edit or delete. Which campers
 * each one is listed for is chosen in the registration flow.
 */
export function ContactList({ contacts, listedFor }: ContactListProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [current, setCurrent] = useState<EmergencyContactFormValues>();

  function open(contact?: EmergencyContact) {
    setCurrent(contact && toFormValues(contact));
    setIsOpen(true);
  }

  const newButton = (
    <Button variant="outline" onClick={() => open()}>
      <Plus aria-hidden />
      New contact
    </Button>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Contacts</h1>
        {contacts.length > 0 && newButton}
      </div>

      {contacts.length === 0 ? (
        <EmptyCard>
          <ContactIcon className="size-10" aria-hidden />
          <p>You haven't added any emergency contacts yet.</p>
          {newButton}
        </EmptyCard>
      ) : (
        <ul className="space-y-3">
          {contacts.map((c) => {
            const campers = listedFor[c.id] ?? [];
            return (
              <li key={c.id}>
                <Card>
                  <CardContent className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium">
                        {c.name}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({getRelationshipDisplay(c)})
                        </span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {c.phone}
                        {c.email && ` · ${c.email}`}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {campers.length > 0
                          ? `Listed for ${campers.join(", ")}`
                          : "Not listed for any camper"}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => open(c)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ContactModal
        key={current?.id ?? "new"}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        contact={current}
        isAssignedToCamper={
          current?.id ? (listedFor[current.id]?.length ?? 0) > 0 : false
        }
      />
    </>
  );
}
