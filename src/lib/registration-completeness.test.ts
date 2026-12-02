import { describe, expect, test } from "bun:test";
import { validateMedicalInfoStep } from "./registration-completeness";

const answers = {
  camperId: "c1",
  healthCareNumber: "123456789",
  familyDoctor: "Dr Who",
  doctorPhone: "780-555-0100",
};

describe("validateMedicalInfoStep", () => {
  test("complete once confirmed for the registration's year", () => {
    expect(
      validateMedicalInfoStep({ ...answers, confirmedForYear: 2027 }, 2027),
    ).toBe(true);
  });

  test("last year's confirmation needs renewing", () => {
    expect(
      validateMedicalInfoStep({ ...answers, confirmedForYear: 2026 }, 2027),
    ).toBe(false);
    expect(
      validateMedicalInfoStep({ ...answers, confirmedForYear: null }, 2027),
    ).toBe(false);
  });

  test("a confirmation does not excuse missing answers", () => {
    expect(
      validateMedicalInfoStep(
        { ...answers, doctorPhone: " ", confirmedForYear: 2027 },
        2027,
      ),
    ).toBe(false);
    expect(validateMedicalInfoStep(null, 2027)).toBe(false);
  });
});
