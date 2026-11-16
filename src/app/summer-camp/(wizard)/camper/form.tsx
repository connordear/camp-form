"use client";

import { useState } from "react";
import AddressForm from "./address-modal";
import CamperField from "./field";
import type { Address, AddressFormValues, CamperInfo } from "./schema";

type CamperFormProps = {
  campers: CamperInfo[];
  addresses: Address[];
  /** Max width class for each card; defaults to the card's own. */
  cardMaxWidth?: string;
};

export type OpenAddressFormArgs = {
  camperId: CamperInfo["id"];
  address?: AddressFormValues;
  onAddressCreated?: (addressId: string) => void;
};

export default function CamperForm({
  campers,
  addresses,
  cardMaxWidth,
}: CamperFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentAddress, setCurrentAddress] = useState<AddressFormValues>();
  const [activeCamperId, setActiveCamperId] = useState<CamperInfo["id"]>();
  const [onAddressCreated, setOnAddressCreated] = useState<
    ((addressId: string) => void) | undefined
  >();

  function openAddressForm({
    camperId,
    address,
    onAddressCreated,
  }: OpenAddressFormArgs) {
    setCurrentAddress(address);
    setIsOpen(true);
    setActiveCamperId(camperId);
    // Wrap in a function to store the callback properly in state
    setOnAddressCreated(() => onAddressCreated);
  }

  return (
    <>
      <div className="flex flex-col gap-3 items-center">
        {(campers ?? []).map((camper) => (
          <CamperField
            key={camper.id}
            camper={camper}
            addresses={addresses}
            openAddressForm={openAddressForm}
            maxWidth={cardMaxWidth}
          />
        ))}
      </div>
      <AddressForm
        key={activeCamperId}
        onOpenChange={setIsOpen}
        isOpen={isOpen}
        address={currentAddress}
        camperId={activeCamperId}
        onAddressCreated={onAddressCreated}
      />
    </>
  );
}
