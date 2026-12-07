import { describe, expect, test } from "bun:test";
import type { IncompleteStep } from "./registration-completeness";
import {
  type StepProgress,
  summarizeWizardProgress,
} from "./registration-progress";

const missing = (...steps: IncompleteStep["step"][]) =>
  steps.map((step) => ({ step, label: step }));
const camperName = "Emma";

describe("summarizeWizardProgress", () => {
  test("nothing registered: every step not started", () => {
    const p = summarizeWizardProgress([]);
    const none: StepProgress = { state: "not-started", count: 0, campers: [] };
    expect(p.overview).toEqual(none);
    expect(p["medical-info"]).toEqual(none);
    expect(p.checkout).toEqual(none);
  });

  test("names each camper once, whoever still needs the step", () => {
    const p = summarizeWizardProgress([
      {
        camperName: "Emma",
        status: "incomplete",
        incompleteSteps: missing("camp"),
      },
      {
        camperName: "Emma",
        status: "incomplete",
        incompleteSteps: missing("camp"),
      },
      { camperName: "Liam", status: "paid" },
    ]);
    expect(p.camp).toEqual({ state: "attention", count: 2, campers: ["Emma"] });
  });

  test("a step some registrations still need is flagged with a count", () => {
    const p = summarizeWizardProgress([
      { camperName, status: "incomplete", incompleteSteps: missing("camp") },
      { camperName, status: "ready" },
    ]);
    expect(p.camp).toMatchObject({ state: "attention", count: 1 });
    expect(p.camper).toMatchObject({ state: "complete", count: 0 });
    expect(p.checkout).toMatchObject({ state: "attention", count: 1 });
  });

  test("a step no registration has done is not started", () => {
    const p = summarizeWizardProgress([
      {
        camperName,
        status: "incomplete",
        incompleteSteps: missing("medical-info"),
      },
      {
        camperName,
        status: "incomplete",
        incompleteSteps: missing("medical-info"),
      },
    ]);
    expect(p["medical-info"]).toMatchObject({
      state: "not-started",
      count: 2,
    });
    expect(p.checkout).toMatchObject({ state: "not-started", count: 0 });
  });

  test("paid registrations count as done; refunded ones are ignored", () => {
    const p = summarizeWizardProgress([
      { camperName, status: "paid" },
      { camperName, status: "refunded" },
    ]);
    expect(p.camp).toMatchObject({ state: "complete", count: 0 });
    expect(p.checkout).toMatchObject({ state: "complete", count: 0 });
  });

  test("a closed draft is never offered for payment but still needs its forms", () => {
    const p = summarizeWizardProgress([
      { camperName, status: "closed", incompleteSteps: missing("camp") },
      { camperName: "Liam", status: "closed", incompleteSteps: [] },
    ]);
    expect(p.camp).toMatchObject({ state: "attention", count: 1 });
    expect(p.checkout).toEqual({
      state: "not-started",
      count: 0,
      campers: [],
    });
  });
});
