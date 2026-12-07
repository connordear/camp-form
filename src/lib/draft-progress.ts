// Pure: the admin Drafts view and its tests.
import { isSignupClosed } from "./camp-signup";
import type { IncompleteStep } from "./registration-completeness";
import { REGISTRATION_STEPS, stepLabel } from "./registration-steps";

/**
 * Where a draft stands against its camp's dates:
 * - open: the family can still finish and pay online.
 * - closed: past the sign-up cutoff; only the office can register them.
 * - ended: the camp is over; the draft is only clutter.
 */
export type DraftState = "open" | "closed" | "ended";

export const DRAFT_STATES: { state: DraftState; label: string }[] = [
  { state: "open", label: "Open" },
  { state: "closed", label: "Sign-up closed" },
  { state: "ended", label: "Camp ended" },
];

export function draftState(
  camp: { startDate: string; endDate: string },
  today: string,
): DraftState {
  if (camp.endDate < today) return "ended";
  return isSignupClosed(camp.startDate, today) ? "closed" : "open";
}

/** The wizard steps with a form, in order: Payment has nothing to fill in. */
const FORM_STEPS = REGISTRATION_STEPS.filter((s) => s.step !== "checkout");

export type DraftProgress = {
  stepsDone: number;
  stepsTotal: number;
  /** The first step still to fill in, or "Payment" when every form is done. */
  nextStep: string;
};

export function draftProgress(
  incompleteSteps: IncompleteStep[],
): DraftProgress {
  const missing = new Set(incompleteSteps.map((s) => s.step));
  const next = FORM_STEPS.find((s) => missing.has(s.step));
  return {
    stepsDone: FORM_STEPS.length - missing.size,
    stepsTotal: FORM_STEPS.length,
    nextStep: next ? next.label : stepLabel("checkout"),
  };
}

/** Each address once, in first-seen order, ready to paste into BCC. */
export function uniqueEmails(rows: { parentEmail: string }[]): string[] {
  const seen = new Map<string, string>();
  for (const { parentEmail } of rows) {
    const email = parentEmail.trim();
    if (email && !seen.has(email.toLowerCase())) {
      seen.set(email.toLowerCase(), email);
    }
  }
  return [...seen.values()];
}

function csvCell(value: string | number): string {
  const text = String(value);
  // Quote anything with a delimiter, and neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
