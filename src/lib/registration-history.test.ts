import { describe, expect, test } from "bun:test";
import { groupRegistrationsByYear } from "./registration-history";

describe("groupRegistrationsByYear", () => {
  test("groups newest year first and keeps order within a year", () => {
    const items = [
      { id: "a", year: 2024 },
      { id: "b", year: 2026 },
      { id: "c", year: 2024 },
      { id: "d", year: 2025 },
    ];
    expect(groupRegistrationsByYear(items)).toEqual([
      { year: 2026, items: [{ id: "b", year: 2026 }] },
      { year: 2025, items: [{ id: "d", year: 2025 }] },
      {
        year: 2024,
        items: [
          { id: "a", year: 2024 },
          { id: "c", year: 2024 },
        ],
      },
    ]);
  });

  test("leaves out the excluded year", () => {
    const items = [
      { id: "a", year: 2027 },
      { id: "b", year: 2026 },
    ];
    expect(groupRegistrationsByYear(items, 2027)).toEqual([
      { year: 2026, items: [{ id: "b", year: 2026 }] },
    ]);
  });

  test("a null exclusion keeps every year", () => {
    expect(groupRegistrationsByYear([{ year: 2026 }], null)).toEqual([
      { year: 2026, items: [{ year: 2026 }] },
    ]);
  });

  test("no registrations, no groups", () => {
    expect(groupRegistrationsByYear([])).toEqual([]);
  });
});
