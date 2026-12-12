import { describe, expect, it } from "vitest";
import { periodTable } from "./periods";

const row = (today: string, name: string) => {
  const period = periodTable(today).find((p) => p.name === name);
  return [period?.start, period?.end];
};

describe("the period table of the prompts", () => {
  it("has the six rows of ai.md, in order", () => {
    expect(periodTable("2026-12-13").map((p) => p.name)).toEqual([
      "this month",
      "next month",
      "next 2 months",
      "next 3 months",
      "this year",
      "next year",
    ]);
  });

  it("gives the dates the examples of ai.md and test-set.md expect", () => {
    // "luna viitoare", asked on 2026-12-13.
    expect(row("2026-12-13", "next month")).toEqual(["2027-01-01", "2027-01-31"]);
    // "în următoarele două luni", entered on 2026-12-13.
    expect(row("2026-12-13", "next 2 months")).toEqual(["2026-12-13", "2027-02-13"]);
    // "this month", asked on 2026-12-10.
    expect(row("2026-12-10", "this month")).toEqual(["2026-12-01", "2026-12-31"]);
  });

  it("this year and next year are whole calendar years; next 3 months starts today", () => {
    expect(row("2026-12-13", "this year")).toEqual(["2026-01-01", "2026-12-31"]);
    expect(row("2026-12-13", "next year")).toEqual(["2027-01-01", "2027-12-31"]);
    expect(row("2026-12-13", "next 3 months")).toEqual(["2026-12-13", "2027-03-13"]);
  });

  it("a day the end month does not have becomes its last day", () => {
    expect(row("2026-12-31", "next 2 months")).toEqual(["2026-12-31", "2027-02-28"]);
    expect(row("2027-11-30", "next 3 months")).toEqual(["2027-11-30", "2028-02-29"]);
    expect(row("2027-01-31", "next month")).toEqual(["2027-02-01", "2027-02-28"]);
    expect(row("2028-01-15", "next month")).toEqual(["2028-02-01", "2028-02-29"]);
  });
});
