import { HomeIcon, type LucideIcon, SunIcon, TentIcon } from "lucide-react";

export type SiteLink = { href: string; label: string; icon: LucideIcon };

export const HOME_LINK: SiteLink = { href: "/", label: "Home", icon: HomeIcon };

/**
 * The site's sections: beside the logo on wide screens, in the menu sheet on
 * phones. A plain module, not a client one, so the server-rendered
 * signed-out header can read it too.
 */
export const SITE_SECTIONS: SiteLink[] = [
  { href: "/summer-camp", label: "Summer Camp", icon: SunIcon },
  { href: "/campground", label: "Campground", icon: TentIcon },
];
