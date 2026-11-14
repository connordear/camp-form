import { redirect } from "next/navigation";
import { SaveAndContinueButton } from "@/components/forms/save-and-continue-button";
import { getRegistrationContext } from "@/lib/services/registration-context";
import { WizardHeading } from "./wizard-heading";

/**
 * The registration steps, always for the upcoming summer. Between the last
 * camp ending and next year's camps being added there is nothing to register
 * for, so the steps send families back to the hub.
 */
export default async function WizardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { year } = await getRegistrationContext();
  if (year === null) redirect("/summer-camp");

  return (
    <>
      <WizardHeading year={year} />
      {children}
      <SaveAndContinueButton />
    </>
  );
}
