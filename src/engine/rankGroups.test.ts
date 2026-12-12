import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { combinations } from "./groups";
import { testData, type TestData } from "./testData";

const TODAY = "2026-12-13";

const run = (data: TestData, input: QueryInput = {}) =>
  runEngine(fillQueryDefaults(input), testData(data), TODAY);

describe("keeping only the best groups", () => {
  const data: TestData = {
    talents: [null, 100, 100, 100, 800, 900, 900].map((reach, i) => ({
      id: "tal_" + i, reach, segments: ["s" + (i % 3)], divisionId: "div_" + (i % 3),
    })),
    projects: [{ id: "prj_1", talents: ["tal_0"], segments: ["s1"] }, { id: "prj_2", talents: ["tal_4", "tal_5"] }],
    restrictions: [["tal_2", "tal_3"]],
  };

  it("agrees with ranking every eligible triple individually, including ties at the cut", () => {
    const ids = data.talents!.map((t) => t.id);
    for (const anchor of [null, "prj_1", "tal_3"]) {
      const query: QueryInput = { resultType: "groups", groupSize: 3 };
      if (anchor !== null) {
        query.anchorType = anchor === "prj_1" ? "project" : "talent";
        query.anchorId = anchor;
      }
      const all = combinations(ids, 3)
        .filter((members) => anchor !== "tal_3" || members.includes(anchor))
        .flatMap((members) => run(data, { ...query, excludeTalentIds: ids.filter((id) => !members.includes(id)) }).opportunities);
      const reach = (group: (typeof all)[number]) => group.members.reduce((sum, t) => sum + (t.reach ?? 0), 0);
      all.sort((a, b) => b.score - a.score || reach(b) - reach(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      for (const limit of [1, 3, 10]) {
        expect(run(data, { ...query, limit }).opportunities).toEqual(all.slice(0, limit));
      }
    }
  });
});
