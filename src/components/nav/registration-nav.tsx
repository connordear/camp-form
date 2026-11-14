"use client";

import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleIcon,
  ListIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StepProgress, WizardProgress } from "@/lib/registration-progress";
import {
  REGISTRATION_HUB_PATH,
  REGISTRATION_STEPS,
  type RegistrationStepSlug,
  stepHref,
  stepIndexForPath,
} from "@/lib/registration-steps";
import { cn } from "@/lib/utils";

type RegistrationNavProps = {
  /** The summer the wizard registers for; null hides the steps. */
  year: number | null;
  progress: WizardProgress | null;
};

const HUB_LABEL = "My registrations";

function stepNote(step: RegistrationStepSlug, progress: StepProgress) {
  if (step === "checkout") {
    return progress.count > 0 ? `${progress.count} ready` : null;
  }
  return progress.state === "attention" ? `${progress.count} to finish` : null;
}

const STATE_TEXT = {
  complete: "complete",
  attention: "needs attention",
  "not-started": "not started",
} as const;

function StepMark({
  step,
  progress,
}: {
  step: RegistrationStepSlug;
  progress: StepProgress;
}) {
  // Payment is an action, not a form: it only gets a mark once it is done.
  if (step === "checkout" && progress.state !== "complete") {
    return <span className="size-4 shrink-0" aria-hidden />;
  }
  switch (progress.state) {
    case "complete":
      return (
        <CheckCircle2Icon
          className="size-4 shrink-0 text-green-600 dark:text-green-400"
          aria-hidden
        />
      );
    case "attention":
      return (
        <AlertCircleIcon
          className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden
        />
      );
    default:
      return (
        <CircleIcon
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
      );
  }
}

function itemClass(active: boolean) {
  return cn(
    "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
    active
      ? "bg-muted text-foreground"
      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
  );
}

/**
 * The registration section's navigation: "My registrations", then this
 * summer's steps with a status mark each. A vertical list on wide screens,
 * a "Step 3 of 6" menu on phones.
 */
export default function RegistrationNav({
  year,
  progress,
}: RegistrationNavProps) {
  const pathname = usePathname();
  const onHub = pathname === REGISTRATION_HUB_PATH;
  const stepIndex = stepIndexForPath(pathname);
  const showSteps = year !== null && progress != null;

  const steps = showSteps
    ? REGISTRATION_STEPS.map(({ step, label }, i) => ({
        step,
        label,
        href: stepHref(step),
        active: i === stepIndex,
        progress: progress[step],
        note: stepNote(step, progress[step]),
      }))
    : [];

  const currentStep = steps[stepIndex];
  const mobileLabel = currentStep
    ? `Step ${stepIndex + 1} of ${steps.length} · ${currentStep.label}`
    : HUB_LABEL;

  return (
    <nav aria-label="Registration" className="md:w-56 md:shrink-0 md:pt-8">
      {/* Phones */}
      <div className="md:hidden border-b pb-2">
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
            <DropdownMenuItem asChild>
              <Link
                href={REGISTRATION_HUB_PATH}
                className={cn(onHub && "font-semibold")}
              >
                <ListIcon className="size-4" aria-hidden />
                {HUB_LABEL}
              </Link>
            </DropdownMenuItem>
            {showSteps && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs uppercase tracking-wide text-muted-foreground">
                  Summer {year}
                </DropdownMenuLabel>
                {steps.map((s) => (
                  <DropdownMenuItem key={s.step} asChild>
                    <Link
                      href={s.href}
                      className={cn(s.active && "font-semibold")}
                    >
                      <StepMark step={s.step} progress={s.progress} />
                      <span className="flex-1">{s.label}</span>
                      {s.note && (
                        <span className="text-xs text-muted-foreground">
                          {s.note}
                        </span>
                      )}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Wide screens */}
      <div className="hidden md:block md:border-r md:pr-3 space-y-4">
        <Link
          href={REGISTRATION_HUB_PATH}
          aria-current={onHub ? "page" : undefined}
          className={itemClass(onHub)}
        >
          <ListIcon className="size-4" aria-hidden />
          {HUB_LABEL}
        </Link>
        {showSteps && (
          <div className="space-y-1">
            <p
              id="registration-steps-heading"
              className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Summer {year}
            </p>
            <ol aria-labelledby="registration-steps-heading">
              {steps.map((s) => (
                <li key={s.step}>
                  <Link
                    href={s.href}
                    aria-current={s.active ? "step" : undefined}
                    data-status={s.progress.state}
                    className={itemClass(s.active)}
                  >
                    <StepMark step={s.step} progress={s.progress} />
                    <span className="flex-1">{s.label}</span>
                    {s.note && (
                      <span className="text-xs font-normal text-muted-foreground">
                        {s.note}
                      </span>
                    )}
                    {s.step !== "checkout" && (
                      <span className="sr-only">
                        , {STATE_TEXT[s.progress.state]}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </nav>
  );
}
