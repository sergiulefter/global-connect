import { describe, expect, it } from "vitest";
import { COMPONENTS } from "../shared/opportunity";
import { fraction, HALF, ONE, ZERO } from "./fraction";
import {
  audienceValue,
  connectionValue,
  genreValueBetweenTalents,
  MAX_POINTS,
  platformValue,
} from "./values";

describe("MAX_POINTS", () => {
  it("has the points of the score table, 100 in all", () => {
    expect(COMPONENTS.map((c) => MAX_POINTS[c])).toEqual([25, 20, 15, 15, 10, 5, 5, 5]);
    expect(Object.values(MAX_POINTS).reduce((a, b) => a + b)).toBe(100);
  });
});

describe("audienceValue", () => {
  it("similar_audience: J", () => {
    expect(audienceValue("similar_audience", fraction(2, 3))).toEqual(fraction(2, 3));
    expect(audienceValue("similar_audience", ZERO)).toEqual(ZERO);
    expect(audienceValue("similar_audience", ONE)).toEqual(ONE);
  });

  it("new_audience: 1 - J", () => {
    expect(audienceValue("new_audience", fraction(1, 4))).toEqual(fraction(3, 4));
    expect(audienceValue("new_audience", ZERO)).toEqual(ONE);
    expect(audienceValue("new_audience", ONE)).toEqual(ZERO);
  });

  it("balanced: 1 - |2J - 1|, on both sides of the half", () => {
    expect(audienceValue("balanced", ZERO)).toEqual(ZERO);
    expect(audienceValue("balanced", fraction(1, 4))).toEqual(HALF);
    expect(audienceValue("balanced", fraction(1, 3))).toEqual(fraction(2, 3));
    expect(audienceValue("balanced", HALF)).toEqual(ONE);
    expect(audienceValue("balanced", fraction(2, 3))).toEqual(fraction(2, 3));
    expect(audienceValue("balanced", fraction(3, 4))).toEqual(HALF);
    expect(audienceValue("balanced", ONE)).toEqual(ZERO);
  });
});

describe("connectionValue", () => {
  it("distance 1 is 0.6, distance 2 is 1.0, otherwise 0.2", () => {
    expect(connectionValue(1)).toEqual(fraction(3, 5));
    expect(connectionValue(2)).toEqual(ONE);
    expect(connectionValue(null)).toEqual(fraction(1, 5));
  });
});

describe("genreValueBetweenTalents", () => {
  it("J = 0 gives 0.3, 0 < J < 1 gives 1.0, J = 1 gives 0.6", () => {
    expect(genreValueBetweenTalents(ZERO)).toEqual(fraction(3, 10));
    expect(genreValueBetweenTalents(fraction(1, 3))).toEqual(ONE);
    expect(genreValueBetweenTalents(fraction(99, 100))).toEqual(ONE);
    expect(genreValueBetweenTalents(ONE)).toEqual(fraction(3, 5));
  });
});

describe("platformValue", () => {
  it("at least one shared Platform is 1, none is 0.3", () => {
    expect(platformValue(2)).toEqual(ONE);
    expect(platformValue(1)).toEqual(ONE);
    expect(platformValue(0)).toEqual(fraction(3, 10));
  });
});
