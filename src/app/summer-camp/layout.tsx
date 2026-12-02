import RegistrationTabs from "@/components/nav/registration-tabs";

/**
 * Every summer camp page: the tabs (Overview, Past registrations, Campers,
 * Contacts) beside the page. The registration flow sits inside Overview and
 * adds its own step bar.
 */
export default function RegistrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="mx-auto max-w-6xl px-4 md:flex md:gap-8">
      <RegistrationTabs />
      <div className="relative min-w-0 flex-1 pt-6 pb-20 md:pt-8">
        {children}
      </div>
    </div>
  );
}
