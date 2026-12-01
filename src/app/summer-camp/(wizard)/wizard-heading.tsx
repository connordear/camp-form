"use client";

import { usePathname } from "next/navigation";
import { REGISTRATION_STEPS, stepIndexForPath } from "@/lib/registration-steps";

/**
 * The registration flow's title, above the step bar and in line with it, so
 * the year reads as covering every step. The step bar already shows the
 * current step, so its name is only spelled out for screen readers.
 */
export function WizardHeading({ year }: { year: number }) {
  const step = REGISTRATION_STEPS[stepIndexForPath(usePathname())];
  return (
    <header className="mb-4">
      <h1 className="text-xl font-bold md:text-2xl">{year} summer camp registration</h1>
      {step && <h2 className="sr-only">{step.label}</h2>}
    </header>
  );
}
