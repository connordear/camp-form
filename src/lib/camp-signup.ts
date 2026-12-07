// Pure: shared by the overview form, checkout and their save actions.
import { campgroundToday, daysUntil } from "@/lib/campground/dates";

/** Sign-up for a camp closes this many days before it starts. */
export const SIGNUP_CLOSES_DAYS_BEFORE = 5;

/**
 * Online sign-up for a camp starting on `startDate` closes 5 days before it
 * starts. Counts calendar days at camp, so the cutoff falls at midnight there.
 * After that a family can still finish the forms, but only the office can
 * register them (see the admin Drafts view).
 */
export function isSignupClosed(
  startDate: string,
  today: string = campgroundToday(),
): boolean {
  return daysUntil(startDate, today) <= SIGNUP_CLOSES_DAYS_BEFORE;
}

/**
 * A camp opens for sign-up once it has a price (a registration needs one)
 * and closes 5 days before it starts.
 */
export function isCampClosed(
  camp: { startDate: string; prices: unknown[] },
  today: string = campgroundToday(),
): boolean {
  return camp.prices.length === 0 || isSignupClosed(camp.startDate, today);
}
