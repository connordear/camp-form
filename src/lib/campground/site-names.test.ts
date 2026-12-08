import { describe, expect, test } from "bun:test";
import {
  clampMapPercent,
  duplicateSiteName,
  siteMarkerLabel,
} from "./site-names";

describe("duplicateSiteName", () => {
  test("increments a trailing number", () => {
    expect(duplicateSiteName("Site 1", ["Site 1"])).toBe("Site 2");
    expect(duplicateSiteName("Site 9", ["Site 9"])).toBe("Site 10");
    expect(duplicateSiteName("Lakeside 12", [])).toBe("Lakeside 13");
    expect(duplicateSiteName("7", ["7"])).toBe("8");
  });

  test("skips numbers already in use", () => {
    expect(duplicateSiteName("Site 1", ["Site 1", "Site 2", "site 3"])).toBe(
      "Site 4",
    );
  });

  test("keeps zero padding", () => {
    expect(duplicateSiteName("Site 01", ["Site 01"])).toBe("Site 02");
    expect(duplicateSiteName("Site 09", ["Site 09"])).toBe("Site 10");
  });

  test("moves a trailing letter to the next one", () => {
    expect(duplicateSiteName("Site A", ["Site A"])).toBe("Site B");
    expect(duplicateSiteName("Site B", ["Site A", "Site B"])).toBe("Site C");
    expect(duplicateSiteName("Site c", ["Site c"])).toBe("Site d");
    expect(duplicateSiteName("A", ["A"])).toBe("B");
  });

  test("skips letters already in use", () => {
    expect(duplicateSiteName("Site A", ["Site A", "Site B", "site c"])).toBe(
      "Site D",
    );
  });

  test("adds (copy) once no later letter is free", () => {
    expect(duplicateSiteName("Site Z", ["Site Z"])).toBe("Site Z (copy)");
    expect(duplicateSiteName("Site Y", ["Site Y", "Site Z"])).toBe(
      "Site Y (copy)",
    );
  });

  test("adds (copy) when the name does not end in a number or letter", () => {
    expect(duplicateSiteName("Lakeside", ["Lakeside"])).toBe("Lakeside (copy)");
    expect(duplicateSiteName("Site AB", [])).toBe("Site AB (copy)");
    expect(duplicateSiteName("Site 1 East", [])).toBe("Site 1 East (copy)");
    expect(duplicateSiteName("Site A (copy)", [])).toBe("Site A (copy) (copy)");
  });

  test("treats a very long trailing number as part of the name", () => {
    expect(duplicateSiteName("Lot 10000000000000000000", [])).toBe(
      "Lot 10000000000000000000 (copy)",
    );
    expect(duplicateSiteName("Permit 9007199254740993", [])).toBe(
      "Permit 9007199254740993 (copy)",
    );
    expect(duplicateSiteName("Site 999999999999999", [])).toBe(
      "Site 1000000000000000",
    );
  });

  test("numbers further copies", () => {
    expect(
      duplicateSiteName("Lakeside", [
        "Lakeside",
        "Lakeside (copy)",
        "Lakeside (copy 2)",
      ]),
    ).toBe("Lakeside (copy 3)");
  });

  test("ignores surrounding spaces", () => {
    expect(duplicateSiteName("  Site 1 ", ["Site 1"])).toBe("Site 2");
  });
});

describe("siteMarkerLabel", () => {
  test("uses the site number, or the start of the name", () => {
    expect(siteMarkerLabel("Site 7")).toBe("7");
    expect(siteMarkerLabel("Site 09")).toBe("9");
    expect(siteMarkerLabel("Lakeside")).toBe("Lak");
    expect(siteMarkerLabel("Site A")).toBe("A");
    expect(siteMarkerLabel("site l")).toBe("L");
  });
});

describe("clampMapPercent", () => {
  test("keeps markers on the map", () => {
    expect(clampMapPercent(-3)).toBe(0);
    expect(clampMapPercent(104)).toBe(100);
    expect(clampMapPercent(33.333)).toBe(33.3);
  });
});
