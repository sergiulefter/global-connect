import { expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, parseQuery } from "../shared/query";
import { runEngine } from "./engine";
import { ideaType } from "./ideas";
import { indexData } from "./indexData";
import { testData } from "./testData";

const today = "2026-12-13";
const fixed = { resultType: "ideas", anchorType: "talent", anchorId: "tal_x" } as const;
const talents = [{ id: "tal_x" }, { id: "tal_y" }, { id: "tal_z" }];
const data = testData({ talents, projects: [
  { id: "prj_a", type: "song", talents: ["tal_x"] },
  { id: "prj_b", type: "film", talents: ["tal_x"], startDate: "2025-01-01" },
  { id: "prj_c", type: "song", talents: ["tal_x"], status: "proposed" },
  { id: "prj_d", type: "song", talents: ["tal_x"], status: "active", startDate: "2027-01-01" },
] });

it("uses the most recent tied format, ignoring future and proposed Projects", () => {
  const idx = indexData(data, today);
  expect(ideaType("tal_x", idx)).toBe("film");
  expect(ideaType("tal_y", idx)).toBe("video_series");
  expect(parseQuery({ resultType: "ideas" }).success).toBe(false);
  expect(parseQuery({ ...fixed, intent: "facts" }).success).toBe(false);
});

it("ranks the same groups with the resolved type, never changing Active Data", () => {
  const before = structuredClone(data);
  for (const projectType of [null, "music_video"] as const) {
    const query = fillQueryDefaults({ ...fixed, projectType });
    const answer = engineResultSchema.parse(runEngine(query, data, today));
    const type = projectType ?? "film";
    const groups = runEngine({ ...query, resultType: "groups", projectType: type }, data, today);
    expect(answer.opportunities).toEqual(groups.opportunities.map((o) => ({ ...o, ideaType: type })));
    expect(answer.opportunities).toHaveLength(2);
    expect(answer.opportunities.every((o) => o.members.some((m) => m.id === "tal_x"))).toBe(true);
  }
  expect(data).toEqual(before);
});

it("keeps slot and group constraints on a new concept", () => {
  const query = fillQueryDefaults({ ...fixed, groupSize: 3, roleSlots: ["host"] });
  expect(runEngine(query, data, today).opportunities).toHaveLength(0);
  expect(runEngine({ ...query, roleSlots: [] }, data, today).opportunities[0].members).toHaveLength(3);
});
