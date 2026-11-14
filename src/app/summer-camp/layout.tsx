import RegistrationNav from "@/components/nav/registration-nav";
import { getUpcomingCampYear } from "@/lib/services/home-service";

/** The registration section: "My registrations" and this summer's steps. */
export default async function RegistrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const year = await getUpcomingCampYear();

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 md:flex md:gap-6 md:pt-0">
      <RegistrationNav year={year} />
      <div className="relative min-w-0 flex-1 pt-4 pb-20 md:pt-8">
        {children}
      </div>
    </div>
  );
}
