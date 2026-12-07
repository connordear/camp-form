"use client";

import { LogOut, TentIcon, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { Session } from "@/lib/auth";
import { authClient } from "@/lib/auth-client";
import { hasAdminPanelAccess } from "@/lib/auth-roles";
import { cn } from "@/lib/utils";
import Logo from "../ui/logo";
import { SiteMenu } from "./site-menu";
import { SITE_SECTIONS } from "./site-sections";

interface NavSignedInProps {
  initialSession: Session;
}

export default function NavSignedIn({ initialSession }: NavSignedInProps) {
  const { data: session } = authClient.useSession();
  const user = session?.user ?? initialSession.user;
  const router = useRouter();
  const pathname = usePathname();

  const role = user.role;
  const userName = user.name || user.email || "User";
  const userInitials = userName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const showAdminLink = hasAdminPanelAccess(role);
  // The admin pages' fixed menu button sits over the left of the header.
  const besideAdminMenu = showAdminLink && pathname.startsWith("/admin");

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <header className="flex justify-between items-center p-4 gap-4 h-16 w-full bg-background border-b">
      <div
        className={cn(
          "flex items-center gap-4",
          besideAdminMenu && "pl-14 md:pl-0",
        )}
      >
        <SiteMenu />
        <NavigationMenu>
          <NavigationMenuList className="flex gap-4">
            <NavigationMenuItem>
              <NavigationMenuLink asChild>
                <Link href="/">
                  <Logo />
                </Link>
              </NavigationMenuLink>
            </NavigationMenuItem>
            {SITE_SECTIONS.map(({ href, label }) => (
              <NavigationMenuItem key={href} className="hidden sm:block">
                <NavigationMenuLink asChild>
                  <Link href={href}>{label}</Link>
                </NavigationMenuLink>
              </NavigationMenuItem>
            ))}
          </NavigationMenuList>
        </NavigationMenu>
      </div>
      <div className="flex gap-4 items-center">
        <ThemeToggle />
        {showAdminLink && <Link href="/admin">Admin</Link>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-full"
            >
              <span className="text-sm font-medium">{userInitials}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="flex items-center justify-start gap-2 p-2">
              <div className="flex flex-col space-y-1 leading-none">
                <p className="font-medium">{userName}</p>
                {user.email && (
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                )}
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/summer-camp" className="cursor-pointer">
                <User className="mr-2 h-4 w-4" />
                My Registrations
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/campground/bookings" className="cursor-pointer">
                <TentIcon className="mr-2 h-4 w-4" />
                My Bookings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleSignOut}
              className="cursor-pointer text-red-600 focus:text-red-600"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
