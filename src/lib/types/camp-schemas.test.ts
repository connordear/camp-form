import { describe, expect, test } from "bun:test";
import {
  campYearInsertSchema,
  createCampWithYearAndPricesSchema,
} from "./camp-schemas";

const campYear = {
  campId: "camp",
  year: 2027,
  capacity: null,
  startDate: "2027-07-05",
  endDate: "2027-07-09",
};

function dateErrors(result: ReturnType<typeof campYearInsertSchema.safeParse>) {
  return (result.error?.issues ?? []).map((i) => [i.path.join("."), i.message]);
}

describe("camp year dates", () => {
  test("accepts dates inside the camp year", () => {
    expect(campYearInsertSchema.safeParse(campYear).success).toBe(true);
  });

  test("rejects a start in another year", () => {
    const result = campYearInsertSchema.safeParse({
      ...campYear,
      startDate: "2026-12-30",
    });
    expect(dateErrors(result)).toEqual([
      ["startDate", "Camp must start in 2027"],
    ]);
  });

  test("accepts an end in the January after, for a camp over New Year", () => {
    const result = campYearInsertSchema.safeParse({
      ...campYear,
      year: 2026,
      startDate: "2026-12-29",
      endDate: "2027-01-02",
    });
    expect(result.success).toBe(true);
  });

  test("rejects an end past the January after", () => {
    const result = campYearInsertSchema.safeParse({
      ...campYear,
      year: 2026,
      startDate: "2026-12-29",
      endDate: "2027-02-01",
    });
    expect(dateErrors(result)).toEqual([
      ["endDate", "Camp must end in 2026 or January 2027"],
    ]);
  });

  test("rejects an end before the start", () => {
    const result = campYearInsertSchema.safeParse({
      ...campYear,
      startDate: "2027-07-09",
      endDate: "2027-07-05",
    });
    expect(dateErrors(result)).toEqual([
      ["endDate", "End date must be on or after the start date"],
    ]);
  });

  test("applies when creating a camp with prices", () => {
    const result = createCampWithYearAndPricesSchema.safeParse({
      name: "asdf",
      description: null,
      year: 2026,
      capacity: null,
      startDate: "2027-01-07",
      endDate: "2027-02-23",
      prices: [{ name: "Full", price: 100, isDayPrice: false }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toEqual([
      "startDate",
      "endDate",
    ]);
  });
});
