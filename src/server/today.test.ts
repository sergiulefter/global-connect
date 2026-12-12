import { describe, expect, it } from "vitest";
import { dateSchema } from "../shared/enums";
import { today } from "./today";

describe("today: the local date of the machine", () => {
  it("is the local calendar day, also just after and just before midnight", () => {
    expect(today(new Date(2026, 11, 13, 0, 5))).toBe("2026-12-13");
    expect(today(new Date(2026, 11, 13, 23, 55))).toBe("2026-12-13");
    expect(today(new Date(2027, 0, 1, 0, 0))).toBe("2027-01-01");
  });

  it("pads the month and the day, and is a date the Engine accepts", () => {
    expect(today(new Date(2027, 2, 7, 12))).toBe("2027-03-07");
    expect(dateSchema.safeParse(today()).success).toBe(true);
  });
});
