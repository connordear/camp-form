"use client";

import { usePathname } from "next/navigation";
import { REGISTRATION_STEPS, stepIndexForPath } from "@/lib/registration-steps";

/**
 * The current step's name, with the camp year it registers for. The step
 * bar above already says which step of six this is.
 */
export function WizardHeading({ year }: { year: number }) {
  const step = REGISTRATION_STEPS[stepIndexForPath(usePathname())];
  if (!step) return null;
  return (
    <div className="mx-auto mb-4 max-w-xl">
      <p className="text-sm font-medium text-muted-foreground">{year} camps</p>
      <h1 className="text-2xl font-bold">{step.label}</h1>
    </div>
  );
}
