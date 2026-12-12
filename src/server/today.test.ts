import { describe, expect, it } from "vitest";
import { dateSchema } from "../shared/enums";
import { today } from "./today";

describe("today in Europe/Bucharest", () => {
  it.each([
    ["2026-12-12T21:59:59.999Z", "2026-12-12"],
    ["2026-12-12T22:00:00.000Z", "2026-12-13"],
    ["2026-12-31T22:00:00.000Z", "2027-01-01"],
    ["2026-07-06T20:59:59.999Z", "2026-07-06"],
    ["2026-07-06T21:00:00.000Z", "2026-07-07"],
  ])("maps %s to %s regardless of the host time zone", (instant, expected) => {
    expect(today(new Date(instant))).toBe(expected);
  });

  it("returns a date the Engine accepts when called without an argument", () => {
    expect(dateSchema.safeParse(today()).success).toBe(true);
  });
});
