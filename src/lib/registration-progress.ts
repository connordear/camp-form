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
 * - attention: some do; `campers` names the ones still to finish it.
 * - not-started: none do yet, or there is nothing to register.
 */
export type StepState = "complete" | "attention" | "not-started";

export type StepProgress = {
  state: StepState;
  /** Registrations still missing the step; for Payment, ready to pay. */
  count: number;
  /** Who those registrations are for, each name once. */
  campers: string[];
};

export type WizardProgress = Record<RegistrationStepSlug, StepProgress>;

type RegistrationLike = {
  camperName: string;
  status: CheckoutStatus;
  incompleteSteps?: IncompleteStep[];
};

const namesOf = (registrations: RegistrationLike[]) => [
  ...new Set(registrations.map((r) => r.camperName)),
];

/**
 * Combines each registration's completeness into one mark per wizard step.
 * Refunded registrations are not coming and do not count.
 */
export function summarizeWizardProgress(
  registrations: RegistrationLike[],
): WizardProgress {
  const active = registrations.filter((r) => r.status !== "refunded");

  const formStep = (step: FormStepSlug): StepProgress => {
    const missing = active.filter((r) =>
      r.incompleteSteps?.some((s) => s.step === step),
    );
    const progress = { count: missing.length, campers: namesOf(missing) };
    if (active.length === 0) return { state: "not-started", ...progress };
    if (missing.length === 0) return { state: "complete", ...progress };
    return {
      state: missing.length === active.length ? "not-started" : "attention",
      ...progress,
    };
  };

  const ready = active.filter((r) => r.status === "ready");
  const allPaid = active.length > 0 && active.every((r) => r.status === "paid");
  const progress = {} as WizardProgress;
  for (const { step } of REGISTRATION_STEPS) {
    progress[step] =
      step === "checkout"
        ? {
            state: allPaid
              ? "complete"
              : ready.length > 0
                ? "attention"
                : "not-started",
            count: ready.length,
            campers: namesOf(ready),
          }
        : formStep(step);
  }
  return progress;
}
