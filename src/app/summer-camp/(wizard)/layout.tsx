import { SaveAndContinueButton } from "@/components/forms/save-and-continue-button";

/** The registration steps, with the button that saves and moves on. */
export default function WizardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      {children}
      <SaveAndContinueButton />
    </>
  );
}
