"use client";

import { usePathname } from "next/navigation";
import { REGISTRATION_STEPS, stepIndexForPath } from "@/lib/registration-steps";

/**
 * The current step's name as the page heading, for screen readers only: the
 * step bar already shows it, and each step shows the year where it matters.
 */
export function WizardHeading() {
  const step = REGISTRATION_STEPS[stepIndexForPath(usePathname())];
  if (!step) return null;
  return <h1 className="sr-only">{step.label}</h1>;
}
