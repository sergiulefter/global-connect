import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

// A and B have worked together twice. B links A to C. D has only a proposed credit.
const data = testData({
  talents: ["A", "B", "C", "D", "H"].map((id) => ({ id })),
  projects: [
    { id: "ab", talents: ["A", "B"] },
    { id: "again", talents: ["A", "B"] },
    { id: "bc", talents: ["B", "C"] },
    { id: "future", talents: ["A", "D"], status: "proposed" },
    { id: "show", talents: [["H", "host"]], type: "video_series", status: "active" },
  ],
});
const rank = (input: QueryInput) => runEngine(fillQueryDefaults(input), data, "2026-12-18").opportunities;
const people = { anchorType: "talent", anchorId: "A", excludeTalentIds: ["H"], profile: "music" } satisfies QueryInput;
const project = { anchorType: "project", anchorId: "show", resultType: "groups" } as const;
const points = (input: QueryInput) => Object.fromEntries(rank(input).map((o) =>
  [o.id, o.reasons.find((r) => r.component === "connection")!.points]));

describe("connection preference", () => {
  it("reorders people under Music while keeping evidence and other components", () => {
    const discovery = rank({ ...people, connectionPreference: "discovery" });
    const proven = rank({ ...people, connectionPreference: "proven" });
    expect(discovery).toEqual(rank(people));
    expect(discovery.map((o) => o.id)).toEqual(["C", "B", "D"]);
    expect(proven.map((o) => o.id)).toEqual(["B", "C", "D"]);
    expect(points(people)).toEqual({ B: 9, C: 15, D: 3 });
    expect(points({ ...people, connectionPreference: "balanced" })).toEqual({ B: 12, C: 12, D: 3 });
    expect(points({ ...people, connectionPreference: "proven" })).toEqual({ B: 15, C: 9, D: 3 });
    for (const o of proven) {
      const original = discovery.find((row) => row.id === o.id)!;
      expect(o.connectionPaths).toEqual(original.connectionPaths);
      expect(o.reasons.filter((r) => r.component !== "connection"))
        .toEqual(original.reasons.filter((r) => r.component !== "connection"));
    }
  });

  it("preserves repeat credit scoring only for Automatic Project groups", () => {
    expect(points(project)).toMatchObject({ "A+B": 18, "A+C": 4, "A+D": 0 });
    expect(points({ ...project, connectionPreference: "discovery" })).toMatchObject({ "A+B": 12, "A+C": 20, "A+D": 4 });
    expect(points({ ...project, connectionPreference: "balanced" })).toMatchObject({ "A+B": 16, "A+C": 16, "A+D": 4 });
    expect(points({ ...project, connectionPreference: "proven" })).toMatchObject({ "A+B": 20, "A+C": 12, "A+D": 4 });
  });

  it("averages all three pairs before rounding and carries preferences into ideas and placements", () => {
    const trio = { ...people, profile: "baseline", groupSize: 3, connectionPreference: "proven" } as const;
    expect(points({ ...trio, resultType: "groups" })["A+B+C"]).toBe(17);
    expect(points({ ...trio, resultType: "ideas", projectType: "song" })["A+B+C"]).toBe(17);
    expect(points({ ...trio, resultType: "projects", additionalTalentIds: ["B", "C"] }).show).toBe(17);
  });

  it("keeps explicit collaboration requirements even when they oppose the preference", () => {
    expect(points({ ...people, collaboration: "never_worked", connectionPreference: "proven" })).toEqual({ C: 9, D: 3 });
    expect(points({ ...people, collaboration: "worked_before", connectionPreference: "discovery" })).toEqual({ B: 9 });
    expect(points({ ...project, collaboration: "worked_before", connectionPreference: "discovery" }))
      .toEqual({ "A+B": 12, "B+C": 12 });
    expect(points({ ...project, collaboration: "never_worked", connectionPreference: "proven" })).not.toHaveProperty("A+B");
  });

  it("leaves people without a Team unchanged", () => {
    expect(rank({ resultType: "people", connectionPreference: "proven" })).toEqual(rank({ resultType: "people" }));
  });
});
