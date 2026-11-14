// Pure: shared by the server layout and its tests.
import type {
  CheckoutStatus,
  IncompleteStep,
} from "./registration-completeness";
import {
  type FormStepSlug,
  REGISTRATION_STEPS,
  type RegistrationStepSlug,
} from "./registration-steps";

/**
 * - complete: every registration this year has the step done.
 * - attention: some do and `count` still need it.
 * - not-started: none do yet, or there is nothing to register.
 */
export type StepState = "complete" | "attention" | "not-started";

export type StepProgress = { state: StepState; count: number };

export type WizardProgress = Record<RegistrationStepSlug, StepProgress>;

type RegistrationLike = {
  status: CheckoutStatus;
  incompleteSteps?: IncompleteStep[];
};

/**
 * Combines each registration's completeness into one mark per wizard step.
 * Refunded registrations are not coming and do not count. For Payment,
 * `count` is how many registrations are ready to pay.
 */
export function summarizeWizardProgress(
  registrations: RegistrationLike[],
): WizardProgress {
  const active = registrations.filter((r) => r.status !== "refunded");

  const formStep = (step: FormStepSlug): StepProgress => {
    if (active.length === 0) return { state: "not-started", count: 0 };
    const missing = active.filter((r) =>
      r.incompleteSteps?.some((s) => s.step === step),
    ).length;
    if (missing === 0) return { state: "complete", count: 0 };
    return {
      state: missing === active.length ? "not-started" : "attention",
      count: missing,
    };
  };

  const ready = active.filter((r) => r.status === "ready").length;
  const allPaid = active.length > 0 && active.every((r) => r.status === "paid");
  const progress = {} as WizardProgress;
  for (const { step } of REGISTRATION_STEPS) {
    progress[step] =
      step === "checkout"
        ? {
            state: allPaid
              ? "complete"
              : ready > 0
                ? "attention"
                : "not-started",
            count: ready,
          }
        : formStep(step);
  }
  return progress;
}
