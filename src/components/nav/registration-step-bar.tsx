"use client";

import { CheckIcon, ChevronDownIcon, LockIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StepProgress, WizardProgress } from "@/lib/registration-progress";
import {
  REGISTRATION_STEPS,
  type RegistrationStepSlug,
  stepHref,
  stepIndexForPath,
} from "@/lib/registration-steps";
import { cn } from "@/lib/utils";

type RegistrationStepBarProps = {
  /** The camp year the flow registers for. */
  year: number;
  progress: WizardProgress;
};

/** Payment can't start until a registration is ready to pay. */
const isLocked = (step: RegistrationStepSlug, progress: StepProgress) =>
  step === "checkout" && progress.state === "not-started";

/** The short note beside a step: who it's waiting on, or what's ready. */
function stepNote(step: RegistrationStepSlug, progress: StepProgress) {
  if (step === "checkout") {
    return progress.count > 0 ? `${progress.count} ready` : null;
  }
  return progress.state === "attention" ? progress.campers.join(", ") : null;
}

/** What a screen reader hears after the step's name. */
function stepStatusText(step: RegistrationStepSlug, progress: StepProgress) {
  if (isLocked(step, progress)) return "locked until a registration is ready";
  if (step === "checkout") {
    if (progress.state === "complete") return "all paid";
    return `${progress.count} ready to pay`;
  }
  switch (progress.state) {
    case "complete":
      return "complete";
    case "attention":
      return `in progress, still to finish for ${progress.campers.join(", ")}`;
    default:
      return "not started";
  }
}

/**
 * The step's number in a circle: a check once done, amber while some
 * campers still need it, a lock on Payment until something is ready.
 */
function StepMarker({
  number,
  step,
  progress,
  active,
}: {
  number: number;
  step: RegistrationStepSlug;
  progress: StepProgress;
  active: boolean;
}) {
  const base =
    "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums";
  if (isLocked(step, progress)) {
    return (
      <span
        className={cn(
          base,
          active
            ? "border-muted-foreground bg-muted text-foreground"
            : "border-dashed text-muted-foreground",
        )}
      >
        <LockIcon className="size-3" aria-hidden />
      </span>
    );
  }
  if (progress.state === "complete") {
    return (
      <span
        className={cn(
          base,
          "border-green-600 bg-green-600 text-white",
          active &&
            "ring-2 ring-green-600/40 ring-offset-2 ring-offset-background",
        )}
      >
        <CheckIcon className="size-3.5" aria-hidden />
      </span>
    );
  }
  if (progress.state === "attention") {
    return (
      <span
        className={cn(
          base,
          "border-amber-500",
          active
            ? "bg-amber-500 text-white dark:text-black"
            : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
        )}
      >
        {number}
      </span>
    );
  }
  return (
    <span
      className={cn(
        base,
        active
          ? "border-foreground bg-foreground text-background"
          : "border-muted-foreground/50 text-muted-foreground",
      )}
    >
      {number}
    </span>
  );
}

/**
 * The registration flow's numbered steps, across the top of each step page:
 * a row of six on wide screens, a "Step 3 of 6" menu on phones.
 */
export default function RegistrationStepBar({
  year,
  progress,
}: RegistrationStepBarProps) {
  const pathname = usePathname();
  const stepIndex = stepIndexForPath(pathname);

  const steps = REGISTRATION_STEPS.map(({ step, label }, i) => ({
    step,
    label,
    number: i + 1,
    href: stepHref(step),
    active: i === stepIndex,
    progress: progress[step],
    note: stepNote(step, progress[step]),
    statusText: stepStatusText(step, progress[step]),
  }));

  const currentStep = steps[stepIndex];
  const mobileLabel = currentStep
    ? `Step ${currentStep.number} of ${steps.length} · ${currentStep.label}`
    : `${year} camps`;

  return (
    <nav aria-label="Registration steps" className="mb-6">
      {/* Phones */}
      <div className="md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              {mobileLabel}
              <ChevronDownIcon className="size-4 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-[var(--radix-dropdown-menu-trigger-width)]"
          >
            <DropdownMenuLabel className="text-xs uppercase tracking-wide text-muted-foreground">
              {year} camps
            </DropdownMenuLabel>
            {steps.map((s) => (
              <DropdownMenuItem key={s.step} asChild>
                <Link href={s.href} className={cn(s.active && "font-semibold")}>
                  <StepMarker {...s} />
                  <span className="flex-1">{s.label}</span>
                  {s.note && (
                    <span className="max-w-28 truncate text-xs text-muted-foreground">
                      {s.note}
                    </span>
                  )}
                  <span className="sr-only">, {s.statusText}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Wide screens */}
      <ol className="hidden md:grid md:grid-cols-6 md:gap-1">
        {steps.map((s) => (
          <li key={s.step} className="min-w-0">
            <Link
              href={s.href}
              aria-current={s.active ? "step" : undefined}
              data-status={s.progress.state}
              title={s.note ?? undefined}
              className={cn(
                "relative flex h-full flex-col items-center gap-1 rounded-md px-1 py-2 text-center text-xs font-medium transition-colors",
                s.active
                  ? "text-foreground after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:rounded-full after:bg-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <StepMarker {...s} />
              <span>{s.label}</span>
              {s.note && (
                <span className="w-full truncate font-normal text-muted-foreground">
                  {s.note}
                </span>
              )}
              <span className="sr-only">, {s.statusText}</span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
