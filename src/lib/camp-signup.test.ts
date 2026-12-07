import { describe, expect, test } from "bun:test";
import { isCampClosed, isSignupClosed } from "./camp-signup";

const today = "2027-07-01";
const priced = [{}];

describe("isCampClosed", () => {
  test("open more than 5 days before the start", () => {
    expect(
      isCampClosed({ startDate: "2027-07-07", prices: priced }, today),
    ).toBe(false);
  });

  test("closed 5 days before the start and after", () => {
    expect(
      isCampClosed({ startDate: "2027-07-06", prices: priced }, today),
    ).toBe(true);
    expect(
      isCampClosed({ startDate: "2027-06-30", prices: priced }, today),
    ).toBe(true);
  });

  test("closed until it has a price", () => {
    expect(isCampClosed({ startDate: "2027-08-01", prices: [] }, today)).toBe(
      true,
    );
  });
});

describe("isSignupClosed", () => {
  test("open until 5 days before the start", () => {
    expect(isSignupClosed("2027-07-07", today)).toBe(false);
    expect(isSignupClosed("2027-07-06", today)).toBe(true);
  });

  test("closed once the camp has started or ended", () => {
    expect(isSignupClosed("2027-06-01", today)).toBe(true);
  });
});
