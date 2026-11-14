import RegistrationNav from "@/components/nav/registration-nav";
import { summarizeWizardProgress } from "@/lib/registration-progress";
import { getRegistrationContext } from "@/lib/services/registration-context";
import { getCheckoutCampers } from "@/lib/services/registration-progress";

/**
 * The registration section: "My registrations", then this summer's steps
 * beside every page. Save actions revalidate this layout so the step marks
 * follow what has been saved.
 */
export default async function RegistrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { userId, year } = await getRegistrationContext();
  const progress =
    year === null
      ? null
      : summarizeWizardProgress(
          (await getCheckoutCampers(userId, year)).flatMap(
            (c) => c.registrations,
          ),
        );

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 md:flex md:gap-6 md:pt-0">
      <RegistrationNav year={year} progress={progress} />
      <div className="relative min-w-0 flex-1 pt-4 pb-20 md:pt-8">
        {children}
      </div>
    </div>
  );
}
