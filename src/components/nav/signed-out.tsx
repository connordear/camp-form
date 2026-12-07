import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { SiteMenu } from "./site-menu";
import { HOME_LINK, SITE_SECTIONS } from "./site-sections";

export default function NavSignedOut() {
  return (
    <header className="flex justify-between items-center p-4 gap-4 h-16 w-full bg-background border-b">
      <SiteMenu includeHome />
      {/* On phones these move into the menu above. */}
      <NavigationMenu className="hidden sm:flex">
        <NavigationMenuList className="flex gap-4">
          {[HOME_LINK, ...SITE_SECTIONS].map(({ href, label }) => (
            <NavigationMenuItem key={href}>
              <NavigationMenuLink asChild>
                <Link href={href}>{label}</Link>
              </NavigationMenuLink>
            </NavigationMenuItem>
          ))}
        </NavigationMenuList>
      </NavigationMenu>
      <div className="flex gap-4 items-center">
        <ThemeToggle />
        <Button variant="outline" asChild>
          <Link href="/sign-in">Sign In</Link>
        </Button>
        <Button asChild>
          <Link href="/sign-up">Sign Up</Link>
        </Button>
      </div>
    </header>
  );
}
