import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestProject } from "./testData";

function groups(projects: TestProject[], input: QueryInput = {}) {
  const query = fillQueryDefaults({
    resultType: "groups", anchorType: "project", anchorId: "V0",
    excludeTalentIds: ["H", "X"], ...input,
  });
  const data = testData({
    talents: ["A", "B", "H", "X", ...(query.groupSize === 3 ? ["C"] : [])].map((id) => ({ id })),
    projects: [{ id: "V0", type: "video_series", returningGuests: true }, ...projects],
  });
  return runEngine(query, data, "2026-12-13").opportunities;
}

function connection(projects: TestProject[], input?: QueryInput) {
  return groups(projects, input)[0].reasons.find((r) => r.component === "connection");
}

describe("connection for groups joining a Project", () => {
  const duet = { id: "duet", talents: ["A", "B"] };
  const cast = { id: "cast", talents: ["A", "B", "X", "H"] };
  const trio = { id: "trio", talents: ["A", "B", "H"] };
  const indirect = [{ id: "a1", talents: ["A", "H"] }, { id: "b1", talents: ["B", "H"] }];

  it("distinguishes no path, a common collaborator, a large cast and a small cast", () => {
    expect(connection([])?.points).toBe(0);
    expect(connection(indirect)?.points).toBe(4);
    expect(connection([cast])?.points).toBe(7);
    expect(connection([trio])?.points).toBe(12);
    expect(connection([duet])?.points).toBe(12);
  });

  it("counts shared episodes once each, skipping their shared parent and capping the total", () => {
    const series: TestProject = { ...duet, id: "V1", type: "video_series" };
    const episode: TestProject = { ...duet, id: "ep1", type: "episode", parentId: "V1" };
    const both = [series, episode, { ...episode, id: "ep2" }];
    expect(connection([series, episode])?.points).toBe(12);
    expect(connection(both)?.points).toBe(18);
    expect(connection([...both, cast])?.points).toBe(19);
    expect(connection([...both, trio])?.points).toBe(20);
  });

  it("keeps a direct link on the Anchor without giving a repeat booking bonus", () => {
    const previous: TestProject = { ...duet, type: "episode", parentId: "V0" };
    expect(connection([previous], { collaboration: "worked_before" })).toMatchObject({
      points: 6, params: { directPairs: 1 },
    });
    expect(groups([previous], { collaboration: "never_worked" })).toEqual([]);
    expect(connection([previous, trio])?.points).toBe(12);
  });

  it("rounds the mean across all three pairs, including the indirect one", () => {
    // AB = 7, AC = 12, BC = 4 through A.
    expect(connection([cast, { id: "ac", talents: ["A", "C"] }], { groupSize: 3 })).toMatchObject({
      points: 8, params: { directPairs: 2, viaPairs: 1, unconnectedPairs: 0 },
    });
  });

  it("keeps discovery scoring without a Project Anchor", () => {
    const discovery = { anchorType: null, anchorId: null };
    expect(connection(indirect, discovery)?.points).toBe(20);
    expect(connection([duet, trio], discovery)?.points).toBe(12);
    expect(connection(indirect, { anchorType: "talent", anchorId: "A" })?.points).toBe(20);
  });
});
