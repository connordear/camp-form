/**
 * The summer camp registration wizard, in order. The side navigation, the
 * Save & Continue button and the completeness checks all read this list.
 */
export const REGISTRATION_STEPS = [
  { step: "overview", label: "Campers & camps" },
  { step: "camper", label: "Camper info" },
  { step: "camp", label: "Camp info" },
  { step: "medical-info", label: "Medical info" },
  { step: "emergency-contact", label: "Emergency contacts" },
  { step: "checkout", label: "Payment" },
] as const;

export type RegistrationStep = (typeof REGISTRATION_STEPS)[number];
export type RegistrationStepSlug = RegistrationStep["step"];
/** The steps with a form; Payment is the last step but holds no data. */
export type FormStepSlug = Exclude<RegistrationStepSlug, "checkout">;

export const REGISTRATION_HUB_PATH = "/summer-camp";

export function stepHref(step: RegistrationStepSlug): string {
  return `${REGISTRATION_HUB_PATH}/${step}`;
}

export function stepLabel(step: RegistrationStepSlug): string {
  return REGISTRATION_STEPS.find((s) => s.step === step)?.label ?? step;
}

/** The wizard step a path belongs to, including pages under it (payment). */
export function stepIndexForPath(pathname: string): number {
  return REGISTRATION_STEPS.findIndex(
    (s) =>
      pathname === stepHref(s.step) ||
      pathname.startsWith(`${stepHref(s.step)}/`),
  );
}

/**
 * Where to fix one step of one registration. The Camp info cards are one per
 * registration; every other step has one card per camper.
 */
export function stepFixHref(
  step: FormStepSlug,
  ids: { camperId: string; registrationId: string },
): string {
  const anchor =
    step === "camp"
      ? registrationAnchor(ids.registrationId)
      : camperAnchor(ids.camperId);
  return `${stepHref(step)}#${anchor}`;
}

export const camperAnchor = (camperId: string) => `camper-${camperId}`;
export const registrationAnchor = (registrationId: string) =>
  `registration-${registrationId}`;
