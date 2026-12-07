import { describe, expect, test } from "bun:test";
import {
  draftProgress,
  draftState,
  toCsv,
  uniqueEmails,
} from "./draft-progress";
import type { IncompleteStep } from "./registration-completeness";

const today = "2027-07-01";
const missing = (...steps: IncompleteStep["step"][]) =>
  steps.map((step) => ({ step, label: step }));

describe("draftState", () => {
  test("open until 5 days before the camp starts", () => {
    expect(
      draftState({ startDate: "2027-07-07", endDate: "2027-07-12" }, today),
    ).toBe("open");
  });

  test("closed from the cutoff through the last day of camp", () => {
    expect(
      draftState({ startDate: "2027-07-06", endDate: "2027-07-10" }, today),
    ).toBe("closed");
    expect(
      draftState({ startDate: "2027-06-28", endDate: "2027-07-01" }, today),
    ).toBe("closed");
  });

  test("ended once the camp is over", () => {
    expect(
      draftState({ startDate: "2027-06-20", endDate: "2027-06-30" }, today),
    ).toBe("ended");
  });
});

describe("draftProgress", () => {
  test("names the first step still to fill in, in wizard order", () => {
    expect(draftProgress(missing("emergency-contact", "camper"))).toEqual({
      stepsDone: 3,
      stepsTotal: 5,
      nextStep: "Camper info",
    });
  });

  test("every form done: next is payment", () => {
    expect(draftProgress([])).toEqual({
      stepsDone: 5,
      stepsTotal: 5,
      nextStep: "Payment",
    });
  });
});

describe("uniqueEmails", () => {
  test("each address once, ignoring case and blanks", () => {
    expect(
      uniqueEmails([
        { parentEmail: "a@x.ca" },
        { parentEmail: "A@x.ca" },
        { parentEmail: " " },
        { parentEmail: "b@x.ca" },
      ]),
    ).toEqual(["a@x.ca", "b@x.ca"]);
  });
});

describe("toCsv", () => {
  test("quotes delimiters and neutralises formulas", () => {
    expect(
      toCsv([
        ["Name", "Note"],
        ['Smith, "Jo"', "=HYPERLINK()"],
      ]),
    ).toBe('Name,Note\r\n"Smith, ""Jo""",\'=HYPERLINK()');
  });
});
