// Pure: shared by the overview form and its save action.
import { campgroundToday, daysUntil } from "@/lib/campground/dates";

/** Sign-up for a camp closes this many days before it starts. */
export const SIGNUP_CLOSES_DAYS_BEFORE = 5;

/**
 * A camp opens for sign-up once it has a price (a registration needs one)
 * and closes 5 days before it starts. Counts calendar days at camp, so the
 * cutoff falls at midnight there.
 */
export function isCampClosed(
  camp: { startDate: string; prices: unknown[] },
  today: string = campgroundToday(),
): boolean {
  return (
    camp.prices.length === 0 ||
    daysUntil(camp.startDate, today) <= SIGNUP_CLOSES_DAYS_BEFORE
  );
}
