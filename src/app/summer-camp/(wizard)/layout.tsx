import { redirect } from "next/navigation";
import { SaveAndContinueButton } from "@/components/forms/save-and-continue-button";
import RegistrationStepBar from "@/components/nav/registration-step-bar";
import { summarizeWizardProgress } from "@/lib/registration-progress";
import { getRegistrationContext } from "@/lib/services/registration-context";
import { getCheckoutCampers } from "@/lib/services/registration-progress";
import { WizardHeading } from "./wizard-heading";

/**
 * The registration flow, under the Overview tab and always for the upcoming
 * camp year, with the numbered step bar above each step. Between the last
 * camp ending and next year's camps being added there is nothing to register
 * for, so the steps send families back to Overview. Save actions revalidate
 * this layout so the step marks follow what has been saved.
 */
export default async function WizardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { userId, year } = await getRegistrationContext();
  if (year === null) redirect("/summer-camp");

  const progress = summarizeWizardProgress(
    (await getCheckoutCampers(userId, year)).flatMap((camper) =>
      camper.registrations.map((r) => ({ ...r, camperName: camper.name })),
    ),
  );

  return (
    <>
      <RegistrationStepBar year={year} progress={progress} />
      <WizardHeading year={year} />
      {children}
      <SaveAndContinueButton />
    </>
  );
}
