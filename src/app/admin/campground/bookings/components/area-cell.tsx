"use client";

import { UsersIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { AreaGuest } from "@/lib/services/booking-admin-service";

interface AreaCellProps {
  /** Spoken name of the cell, e.g. "Tent area, Jul 10 to 12: 3 of 50 spots booked". */
  label: string;
  /** Heading of the list, e.g. "Tent area, Jul 10 to 12". */
  title: string;
  guests: AreaGuest[];
  capacity: number;
  blockReason: string | null;
  className: string;
  style?: React.CSSProperties;
  children: ReactNode;
}

/**
 * One stretch of nights on a shared area in the month grid. A shared area
 * holds many bookings at once, so instead of a bar per booking it shows a
 * count; clicking it lists the guests, each linking to their booking.
 */
export function AreaCell({
  label,
  title,
  guests,
  capacity,
  blockReason,
  className,
  style,
  children,
}: AreaCellProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={label}
          aria-label={label}
          className={className}
          style={style}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="border-b px-3 py-2">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">
            {guests.length} of {capacity} spots booked
          </p>
          {blockReason !== null && (
            <p className="mt-1 text-xs text-muted-foreground">
              Blocked: {blockReason}. No new bookings.
            </p>
          )}
        </div>
        {guests.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">
            No one is booked.
          </p>
        ) : (
          <ul className="max-h-72 overflow-y-auto py-1">
            {guests.map((g) => (
              <li key={g.bookingId}>
                <Link
                  href={`/admin/campground/bookings/${g.bookingId}`}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {g.guestName}
                  </span>
                  {g.status === "pending" && (
                    <Badge variant="outline" className="shrink-0">
                      Awaiting payment
                    </Badge>
                  )}
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <UsersIcon className="size-3.5" aria-hidden />
                    {g.partySize}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
