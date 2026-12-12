import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { readSeedFiles } from "../server/db/seedFiles";
import { connectionDistance, connectionPath, pathToTeam } from "./connection";
import { indexData } from "./indexData";
import { testData } from "./testData";

const ids = (...list: string[]) => list.map((id) => ({ id }));

describe("connectionPath", () => {
  it("distance 1: the two share a Project", () => {
    const index = indexData(
      testData({ talents: ids("tal_a", "tal_b"), projects: [{ id: "prj_1", talents: ["tal_a", "tal_b"] }] }),
    );
    expect(connectionPath("tal_a", "tal_b", index)).toEqual({
      fromId: "tal_a",
      toId: "tal_b",
      distance: 1,
      viaTalentId: null,
      projectIds: ["prj_1"],
    });
  });

  it("distance 1: of several shared Projects, the most recent; ties to the smallest id", () => {
    const index = indexData(
      testData({
        talents: ids("tal_a", "tal_b"),
        projects: [
          { id: "prj_old", startDate: "2023-05-01", talents: ["tal_a", "tal_b"] },
          { id: "prj_new_b", startDate: "2025-03-01", talents: ["tal_a", "tal_b"] },
          { id: "prj_new_a", startDate: "2025-03-01", talents: ["tal_a", "tal_b"] },
        ],
      }),
    );
    expect(connectionPath("tal_a", "tal_b", index).projectIds).toEqual(["prj_new_a"]);
  });

  it("distance 2: a third Talent shares a Project with each; one Project per side, from first", () => {
    const index = indexData(
      testData({
        talents: ids("tal_a", "tal_b", "tal_mid"),
        projects: [
          { id: "prj_a_side", talents: ["tal_a", "tal_mid"] },
          { id: "prj_b_side", talents: ["tal_mid", "tal_b"] },
        ],
      }),
    );
    expect(connectionPath("tal_a", "tal_b", index)).toEqual({
      fromId: "tal_a",
      toId: "tal_b",
      distance: 2,
      viaTalentId: "tal_mid",
      projectIds: ["prj_a_side", "prj_b_side"],
    });
    // The same link read from the other end.
    expect(connectionPath("tal_b", "tal_a", index).projectIds).toEqual(["prj_b_side", "prj_a_side"]);
  });

  it("distance 2: of several Talents in the middle, the one with the smallest circle", () => {
    const index = indexData(
      testData({
        talents: ids("tal_a", "tal_b", "tal_mid_1", "tal_mid_2", "tal_x", "tal_y"),
        projects: [
          // tal_mid_1 has worked with four Talents, tal_mid_2 with two.
          { id: "prj_1", talents: ["tal_a", "tal_mid_1", "tal_x"] },
          { id: "prj_2", talents: ["tal_mid_1", "tal_b", "tal_y"] },
          { id: "prj_3", talents: ["tal_a", "tal_mid_2"] },
          { id: "prj_4", startDate: "2025-01-01", talents: ["tal_a", "tal_mid_2"] },
          { id: "prj_5", talents: ["tal_mid_2", "tal_b"] },
        ],
      }),
    );
    const path = connectionPath("tal_a", "tal_b", index);
    expect(path.viaTalentId).toBe("tal_mid_2");
    expect(path.projectIds).toEqual(["prj_4", "prj_5"]);
  });

  it("distance 2: equal circles go to the smallest id", () => {
    const index = indexData(
      testData({
        talents: ids("tal_a", "tal_b", "tal_mid_2", "tal_mid_1"),
        projects: [
          { id: "prj_1", talents: ["tal_a", "tal_mid_2"] },
          { id: "prj_2", talents: ["tal_mid_2", "tal_b"] },
          { id: "prj_3", talents: ["tal_a", "tal_mid_1"] },
          { id: "prj_4", talents: ["tal_mid_1", "tal_b"] },
        ],
      }),
    );
    expect(connectionPath("tal_a", "tal_b", index).viaTalentId).toBe("tal_mid_1");
  });

  it("a shared Project wins over a Talent in the middle", () => {
    const index = indexData(
      testData({
        talents: ids("tal_a", "tal_b", "tal_mid"),
        projects: [{ id: "prj_all", talents: ["tal_a", "tal_b", "tal_mid"] }],
      }),
    );
    expect(connectionPath("tal_a", "tal_b", index).distance).toBe(1);
  });

  it("no path at three steps or more, and none without Projects", () => {
    const index = indexData(
      testData({
        talents: ids("tal_a", "tal_b", "tal_c", "tal_d", "tal_alone"),
        projects: [
          { id: "prj_1", talents: ["tal_a", "tal_b"] },
          { id: "prj_2", talents: ["tal_b", "tal_c"] },
          { id: "prj_3", talents: ["tal_c", "tal_d"] },
        ],
      }),
    );
    const none = { distance: null, viaTalentId: null, projectIds: [] };
    expect(connectionPath("tal_a", "tal_d", index)).toEqual({ fromId: "tal_a", toId: "tal_d", ...none });
    expect(connectionPath("tal_a", "tal_alone", index)).toMatchObject(none);
  });

  it("weak links are not steps: a shared Genre or Division connects nobody", () => {
    const index = indexData(
      testData({
        talents: [
          { id: "tal_a", genres: ["gen_pop"], segments: ["seg_1"] },
          { id: "tal_b", genres: ["gen_pop"], segments: ["seg_1"] },
        ],
      }),
    );
    expect(connectionPath("tal_a", "tal_b", index).distance).toBeNull();
  });
});

describe("pathToTeam", () => {
  const index = indexData(
    testData({
      talents: ids("tal_cand", "tal_host_a", "tal_host_b", "tal_host_c", "tal_mid"),
      projects: [
        { id: "prj_1", talents: ["tal_cand", "tal_mid"] },
        { id: "prj_2", talents: ["tal_mid", "tal_host_a"] },
        { id: "prj_3", talents: ["tal_cand", "tal_host_c"] },
        { id: "prj_4", talents: ["tal_mid", "tal_host_b"] },
      ],
    }),
  );

  it("goes to the Team member at the smallest distance", () => {
    const path = pathToTeam("tal_cand", ["tal_host_a", "tal_host_b", "tal_host_c"], index);
    expect(path).toMatchObject({ toId: "tal_host_c", distance: 1, projectIds: ["prj_3"] });
  });

  it("equal distances go to the smallest id", () => {
    const path = pathToTeam("tal_cand", ["tal_host_a", "tal_host_b"], index);
    expect(path).toMatchObject({ toId: "tal_host_a", distance: 2, viaTalentId: "tal_mid" });
  });

  it("a connected Team member wins over an unconnected one with a smaller id", () => {
    // tal_host_a is three steps from tal_host_c, tal_host_b is two steps from tal_host_a.
    const path = pathToTeam("tal_host_a", ["tal_host_b", "tal_host_c"], index);
    expect(path).toMatchObject({ toId: "tal_host_b", distance: 2, viaTalentId: "tal_mid" });
  });

  it("with no connection to anyone, the path still names the smallest id", () => {
    // tal_host_c reaches both hosts only in three steps: cand, mid, host.
    const far = pathToTeam("tal_host_c", ["tal_host_a", "tal_host_b"], index);
    expect(far).toEqual({
      fromId: "tal_host_c",
      toId: "tal_host_a",
      distance: null,
      viaTalentId: null,
      projectIds: [],
    });
  });

  it("there is no path when the Team is empty", () => {
    expect(pathToTeam("tal_cand", [], index)).toBeNull();
  });
});

describe("connectionDistance", () => {
  // The score of a group reads the distance alone; the card shows the path.
  // The two must never disagree, so they are compared on the real Dataset.
  it("is the distance of the Connection Path, for every pair of Talents of the Dataset", () => {
    const seed = indexData(readSeedFiles(join(process.cwd(), "data", "seed")));
    const distances = new Set<1 | 2 | null>();
    for (const a of seed.talentIds) {
      for (const b of seed.talentIds) {
        if (a === b) continue;
        const distance = connectionDistance(a, b, seed);
        expect(distance).toBe(connectionPath(a, b, seed).distance);
        distances.add(distance);
      }
    }
    expect(distances).toEqual(new Set([1, 2, null]));
  });
});
