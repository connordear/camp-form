import { PlusIcon, UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyCard } from "@/components/registration/empty-card";
import { Button } from "@/components/ui/button";
import { stepHref } from "@/lib/registration-steps";
import { getRegistrationContext } from "@/lib/services/registration-context";
import { getAddresses, getCampers } from "../(wizard)/camper/actions";
import CamperForm from "../(wizard)/camper/form";
import { getMedicalInfo } from "../(wizard)/medical-info/actions";
import MedicalInfoField from "../(wizard)/medical-info/field";
import { MedicalPrivacyNotice } from "../(wizard)/medical-info/privacy-notice";

export const metadata: Metadata = { title: "Campers" };

/**
 * The Campers tab: every camper in the family, registered this year or not,
 * with their details and medical info. The same cards as the registration
 * flow, each saved on its own. Campers are added in the flow, with a camp.
 */
export default async function CampersPage() {
  const [{ year, attendingCamperIds }, campers, addresses, medical] =
    await Promise.all([
      getRegistrationContext(),
      getCampers(),
      getAddresses(),
      getMedicalInfo(),
    ]);
  const family = campers ?? [];

  return (
    <div className="max-w-2xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Campers</h1>
        {year !== null && (
          <Button asChild variant="outline">
            <Link href={stepHref("overview")}>
              <PlusIcon aria-hidden />
              Register a camper
            </Link>
          </Button>
        )}
      </div>

      {family.length === 0 ? (
        <div>
          <EmptyCard>
            <UsersIcon className="size-10" aria-hidden />
            <p>You haven't added any campers yet.</p>
          </EmptyCard>
        </div>
      ) : (
        <>
          <div className="flex justify-center">
            <MedicalPrivacyNotice />
          </div>
          {family.map((camper) => {
            const medicalInfo = medical.find((m) => m.camper.id === camper.id);
            const name = `${camper.firstName} ${camper.lastName}`;
            return (
              <section
                key={camper.id}
                aria-label={name}
                className="space-y-3 border-t pt-6"
              >
                {/* Both cards as wide as the medical one, which needs it. */}
                <CamperForm
                  campers={[camper]}
                  addresses={addresses}
                  cardMaxWidth="max-w-2xl"
                />
                {medicalInfo && (
                  // Only campers coming this summer are asked to re-confirm.
                  <MedicalInfoField
                    data={medicalInfo}
                    year={attendingCamperIds.includes(camper.id) ? year : null}
                  />
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
