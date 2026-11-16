"use client";

import {
  ContactIcon,
  HistoryIcon,
  LayoutListIcon,
  type LucideIcon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  REGISTRATION_TABS,
  type RegistrationTab,
  tabForPath,
} from "@/lib/registration-steps";
import { cn } from "@/lib/utils";

const ICONS: Record<RegistrationTab, LucideIcon> = {
  overview: LayoutListIcon,
  past: HistoryIcon,
  campers: UsersIcon,
  contacts: ContactIcon,
};

/**
 * The summer camp tabs, on every registration page: a vertical list on wide
 * screens, a row across the top on phones. The registration flow counts as
 * Overview.
 */
export default function RegistrationTabs() {
  const current = tabForPath(usePathname());

  return (
    <nav
      aria-label="Summer camp"
      className="-mx-4 border-b px-4 md:mx-0 md:w-52 md:shrink-0 md:border-b-0 md:border-r md:px-0 md:min-h-[calc(100svh-4rem)] md:pr-3 md:pt-8"
    >
      <ul className="flex md:flex-col md:gap-1">
        {REGISTRATION_TABS.map((t) => {
          const Icon = ICONS[t.tab];
          const active = t.tab === current;
          return (
            <li key={t.tab} className="flex-1 md:flex-none">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-center gap-2 border-b-2 px-2 py-3 text-sm font-medium transition-colors md:justify-start md:rounded-md md:border-b-0 md:px-3 md:py-2",
                  active
                    ? "border-foreground text-foreground md:bg-muted"
                    : "border-transparent text-muted-foreground hover:text-foreground md:hover:bg-muted/60",
                )}
              >
                <Icon className="hidden size-4 shrink-0 md:block" aria-hidden />
                {"shortLabel" in t ? (
                  <>
                    <span className="md:hidden">{t.shortLabel}</span>
                    <span className="hidden md:inline">{t.label}</span>
                  </>
                ) : (
                  t.label
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
