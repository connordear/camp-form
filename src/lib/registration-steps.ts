/**
 * The summer camp registration flow, in order. It lives under the Overview
 * tab; its step bar, the Save & Continue button and the completeness checks
 * all read this list.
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

/**
 * The tabs on every summer camp page. Overview is the registration flow's
 * first step; the others edit what the family keeps from year to year.
 */
export const REGISTRATION_TABS = [
  {
    tab: "overview",
    label: "Overview",
    href: `${REGISTRATION_HUB_PATH}/overview`,
  },
  {
    tab: "past",
    label: "Past registrations",
    shortLabel: "Past",
    href: `${REGISTRATION_HUB_PATH}/past`,
  },
  {
    tab: "campers",
    label: "Campers",
    href: `${REGISTRATION_HUB_PATH}/campers`,
  },
  {
    tab: "contacts",
    label: "Contacts",
    href: `${REGISTRATION_HUB_PATH}/contacts`,
  },
] as const;

export type RegistrationTab = (typeof REGISTRATION_TABS)[number]["tab"];

/** The tab a path belongs to; the registration flow is under Overview. */
export function tabForPath(pathname: string): RegistrationTab {
  const match = REGISTRATION_TABS.find(
    (t) =>
      t.tab !== "overview" &&
      (pathname === t.href || pathname.startsWith(`${t.href}/`)),
  );
  return match?.tab ?? "overview";
}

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
 * registration; every other step has one card per camper. Medical cards have
 * their own anchor because the Campers tab shows them beside camper info.
 */
export function stepFixHref(
  step: FormStepSlug,
  ids: { camperId: string; registrationId: string },
): string {
  const anchor =
    step === "camp"
      ? registrationAnchor(ids.registrationId)
      : step === "medical-info"
        ? medicalAnchor(ids.camperId)
        : camperAnchor(ids.camperId);
  return `${stepHref(step)}#${anchor}`;
}

export const camperAnchor = (camperId: string) => `camper-${camperId}`;
export const medicalAnchor = (camperId: string) => `medical-${camperId}`;
export const registrationAnchor = (registrationId: string) =>
  `registration-${registrationId}`;
