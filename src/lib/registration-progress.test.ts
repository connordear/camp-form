import { describe, expect, test } from "bun:test";
import type { IncompleteStep } from "./registration-completeness";
import { summarizeWizardProgress } from "./registration-progress";

const missing = (...steps: IncompleteStep["step"][]) =>
  steps.map((step) => ({ step, label: step }));

describe("summarizeWizardProgress", () => {
  test("nothing registered: every step not started", () => {
    const p = summarizeWizardProgress([]);
    expect(p.overview).toEqual({ state: "not-started", count: 0 });
    expect(p["medical-info"]).toEqual({ state: "not-started", count: 0 });
    expect(p.checkout).toEqual({ state: "not-started", count: 0 });
  });

  test("a step some registrations still need is flagged with a count", () => {
    const p = summarizeWizardProgress([
      { status: "incomplete", incompleteSteps: missing("camp") },
      { status: "ready" },
    ]);
    expect(p.camp).toEqual({ state: "attention", count: 1 });
    expect(p.camper).toEqual({ state: "complete", count: 0 });
    expect(p.checkout).toEqual({ state: "attention", count: 1 });
  });

  test("a step no registration has done is not started", () => {
    const p = summarizeWizardProgress([
      { status: "incomplete", incompleteSteps: missing("medical-info") },
      { status: "incomplete", incompleteSteps: missing("medical-info") },
    ]);
    expect(p["medical-info"]).toEqual({ state: "not-started", count: 2 });
    expect(p.checkout).toEqual({ state: "not-started", count: 0 });
  });

  test("paid registrations count as done; refunded ones are ignored", () => {
    const p = summarizeWizardProgress([
      { status: "paid" },
      { status: "refunded" },
    ]);
    expect(p.camp).toEqual({ state: "complete", count: 0 });
    expect(p.checkout).toEqual({ state: "complete", count: 0 });
  });
});
