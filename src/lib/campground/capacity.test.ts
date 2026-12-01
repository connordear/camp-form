import { describe, expect, test } from "bun:test";
import {
  AREA_BLOCK_SLOT,
  assignSlots,
  nightUsage,
  spotsFreeForStay,
  type TakenNight,
} from "./capacity";

const booked = (night: string, slot: number, id = `b${slot}`): TakenNight => ({
  night,
  slot,
  bookingId: id,
});
const block = (night: string): TakenNight => ({
  night,
  slot: AREA_BLOCK_SLOT,
  bookingId: null,
});

describe("assignSlots", () => {
  test("takes spot 0 on empty nights", () => {
    expect(assignSlots(["2026-07-01", "2026-07-02"], [], 3)).toEqual(
      new Map([
        ["2026-07-01", 0],
        ["2026-07-02", 0],
      ]),
    );
  });

  test("takes the lowest free spot on each night separately", () => {
    const rows = [
      booked("2026-07-01", 0),
      booked("2026-07-01", 2),
      booked("2026-07-02", 0),
      booked("2026-07-02", 1),
    ];
    expect(assignSlots(["2026-07-01", "2026-07-02"], rows, 4)).toEqual(
      new Map([
        ["2026-07-01", 1],
        ["2026-07-02", 2],
      ]),
    );
  });

  test("refuses when any night is full", () => {
    const rows = [booked("2026-07-02", 0), booked("2026-07-02", 1)];
    expect(assignSlots(["2026-07-01", "2026-07-02"], rows, 2)).toBeNull();
  });

  test("refuses a blocked night even with spots free", () => {
    expect(assignSlots(["2026-07-01"], [block("2026-07-01")], 50)).toBeNull();
  });

  test("refuses when capacity was lowered below what is booked", () => {
    const rows = [booked("2026-07-01", 0), booked("2026-07-01", 1)];
    expect(assignSlots(["2026-07-01"], rows, 1)).toBeNull();
  });

  test("a site is an area of one", () => {
    expect(assignSlots(["2026-07-01"], [], 1)?.get("2026-07-01")).toBe(0);
    expect(assignSlots(["2026-07-01"], [booked("2026-07-01", 0)], 1)).toBe(
      null,
    );
  });
});

describe("spotsFreeForStay", () => {
  test("is the fewest free on any night", () => {
    const usage = nightUsage([
      booked("2026-07-01", 0),
      booked("2026-07-02", 0),
      booked("2026-07-02", 1),
    ]);
    expect(spotsFreeForStay(["2026-07-01", "2026-07-02"], usage, 5)).toBe(3);
    expect(spotsFreeForStay(["2026-07-03"], usage, 5)).toBe(5);
  });

  test("is zero over a blocked night", () => {
    const usage = nightUsage([block("2026-07-02")]);
    expect(spotsFreeForStay(["2026-07-01", "2026-07-02"], usage, 5)).toBe(0);
  });
});
