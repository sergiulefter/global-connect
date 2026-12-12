import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { fraction, HALF, ONE, ZERO } from "./fraction";
import { indexData } from "./indexData";
import { pairTable, scorePair } from "./pairs";
import { buildTarget } from "./target";
import { testData, type TestData } from "./testData";

function pair(data: TestData, input: QueryInput = {}, a = "tal_a", b = "tal_b") {
  const index = indexData(testData(data));
  const query = fillQueryDefaults(input);
  return scorePair(a, b, buildTarget(query, index), query, index);
}

const two = (a: object, b: object): TestData => ({
  talents: [
    { id: "tal_a", ...a },
    { id: "tal_b", ...b },
  ],
});

describe("a compared pair: audience", () => {
  const data = two({ segments: ["s1", "s2"] }, { segments: ["s2", "s3", "s4"] });

  it("J over the two Talents' Audience Segments, read by the goal", () => {
    expect(pair(data, { goal: "similar_audience" }).audience).toEqual(fraction(1, 4));
    expect(pair(data, { goal: "new_audience" }).audience).toEqual(fraction(3, 4));
    expect(pair(data, { goal: "balanced" }).audience).toEqual(HALF);
  });

  it("does not apply when either Talent has no Audience Segment", () => {
    expect(pair(two({ segments: ["s1"] }, {})).audience).toBeNull();
    expect(pair(two({}, { segments: ["s1"] })).audience).toBeNull();
    expect(pair(two({}, {})).audience).toBeNull();
  });
});

describe("a compared pair: connection", () => {
  const talents = [{ id: "tal_a" }, { id: "tal_b" }, { id: "tal_c" }];

  it("distance 1: they share a Project, value 0.6", () => {
    const scored = pair({ talents, projects: [{ id: "prj_1", talents: ["tal_a", "tal_b"] }] });
    expect([scored.distance, scored.connection, scored.workedTogether]).toEqual([1, fraction(3, 5), true]);
  });

  it("distance 2: a third Talent shares a Project with each, value 1", () => {
    const scored = pair({
      talents,
      projects: [
        { id: "prj_1", talents: ["tal_a", "tal_c"] },
        { id: "prj_2", talents: ["tal_b", "tal_c"] },
      ],
    });
    expect([scored.distance, scored.connection, scored.workedTogether]).toEqual([2, ONE, false]);
  });

  it("otherwise value 0.2", () => {
    const scored = pair({ talents });
    expect([scored.distance, scored.connection, scored.workedTogether]).toEqual([null, fraction(1, 5), false]);
  });
});

describe("a compared pair: genre", () => {
  it("no Genre in common 0.3, some 1, the same Genres 0.6", () => {
    expect(pair(two({ genres: ["pop"] }, { genres: ["rock"] })).genre).toEqual(fraction(3, 10));
    expect(pair(two({ genres: ["pop", "dance"] }, { genres: ["pop"] })).genre).toEqual(ONE);
    expect(pair(two({ genres: ["pop", "dance"] }, { genres: ["dance", "pop"] })).genre).toEqual(fraction(3, 5));
  });

  it("does not apply when either Talent has no Genre", () => {
    expect(pair(two({ genres: ["pop"] }, {})).genre).toBeNull();
    expect(pair(two({}, { genres: ["pop"] })).genre).toBeNull();
  });
});

describe("a compared pair: experience", () => {
  const data: TestData = {
    talents: [{ id: "tal_a" }, { id: "tal_b" }, { id: "tal_c" }],
    projects: [
      { id: "prj_series", type: "video_series" },
      { id: "prj_episode", type: "episode", parentId: "prj_series", talents: ["tal_a"] },
      { id: "prj_film", type: "film", talents: ["tal_b"] },
      { id: "prj_song", type: "song", talents: ["tal_a", "tal_b"] },
    ],
  };

  it("does not apply when the Query has no projectType", () => {
    expect(pair(data).experience).toBeNull();
  });

  it("is the share of the pair with a Project of that type: 0, 0.5 or 1", () => {
    expect(pair(data, { projectType: "festival" }).experience).toEqual(ZERO);
    expect(pair(data, { projectType: "film" }).experience).toEqual(HALF);
    expect(pair(data, { projectType: "song" }).experience).toEqual(ONE);
  });

  it("counts an episode as experience of its series", () => {
    expect(pair(data, { projectType: "video_series" }).experience).toEqual(HALF);
    expect(pair(data, { projectType: "video_series" }, "tal_b", "tal_c").experience).toEqual(ZERO);
  });
});

describe("a compared pair: platform and home", () => {
  it("platform: a shared Platform 1, none shared 0.3", () => {
    expect(pair(two({ platforms: ["youtube"] }, { platforms: ["youtube", "tiktok"] })).platform).toEqual(ONE);
    expect(pair(two({ platforms: ["youtube"] }, { platforms: ["tiktok"] })).platform).toEqual(fraction(3, 10));
  });

  it("platform does not apply when either Talent has no Platform", () => {
    expect(pair(two({ platforms: ["youtube"] }, {})).platform).toBeNull();
    expect(pair(two({}, { platforms: ["youtube"] })).platform).toBeNull();
  });

  it("home is the share of the pair that is not External: 0, 0.5 or 1", () => {
    expect(pair(two({ isExternal: true }, { isExternal: true })).home).toEqual(ZERO);
    expect(pair(two({ isExternal: true }, {})).home).toEqual(HALF);
    expect(pair(two({}, {})).home).toEqual(ONE);
  });
});

describe("a compared pair: what the drop rules of step 3 read", () => {
  it("knows a Restriction and a shared Division", () => {
    const apart = pair(two({ divisionId: "div_a" }, { divisionId: "div_b" }));
    expect([apart.restricted, apart.sameDivision]).toEqual([false, false]);
    const together = pair({ ...two({}, {}), restrictions: [["tal_b", "tal_a"]] });
    expect([together.restricted, together.sameDivision]).toEqual([true, true]);
  });

  it("is the same pair in either order, the smaller id first", () => {
    const data = two({ segments: ["s1"], genres: ["pop"] }, { segments: ["s1", "s2"], genres: ["rock"] });
    expect(pair(data, {}, "tal_b", "tal_a")).toEqual(pair(data, {}, "tal_a", "tal_b"));
    expect(pair(data, {}, "tal_b", "tal_a").ids).toEqual(["tal_a", "tal_b"]);
  });

  it("is scored once per run", () => {
    const index = indexData(testData(two({}, {})));
    const query = fillQueryDefaults({});
    const table = pairTable(buildTarget(query, index), query, index);
    expect(table("tal_b", "tal_a")).toBe(table("tal_a", "tal_b"));
  });
});
