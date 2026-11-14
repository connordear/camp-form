"use client";

import { usePathname } from "next/navigation";
import { REGISTRATION_STEPS, stepIndexForPath } from "@/lib/registration-steps";

/** The current step's name, with the summer it registers for. */
export function WizardHeading({ year }: { year: number }) {
  const step = REGISTRATION_STEPS[stepIndexForPath(usePathname())];
  if (!step) return null;
  return (
    <div className="mx-auto mb-4 max-w-xl">
      <p className="text-sm font-medium text-muted-foreground">Summer {year}</p>
      <h1 className="text-2xl font-bold">{step.label}</h1>
    </div>
  );
}
