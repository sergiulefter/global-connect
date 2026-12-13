import { expect, it } from "vitest";
import { testData } from "../../engine/testData";
import { loadDataset } from "../db/seedFiles";
import { readChange } from "./change";
import { newProblems, resultOf } from "./result";

it("removes dependent episodes recursively and detaches surviving child Projects", () => {
  const before = testData({
    talents: [{ id: "host" }],
    projects: [
      { id: "root", type: "video_series", talents: ["host"] },
      { id: "episode", type: "episode", parentId: "root", talents: ["host"] },
      { id: "child", type: "episode", parentId: "episode", talents: ["host"] },
      { id: "song", type: "song", parentId: "child", talents: ["host"] },
    ],
  });
  const after = resultOf({ action: "remove", entity: "project", recordId: "root", before: null, after: null }, before);
  expect(after.projects).toMatchObject([{ id: "song", parentId: null }]);
  expect(after.projectTalents.map((r) => r.projectId)).toEqual(["song"]);
});

it("protects the NIBIRU lineups at creation, approval and after a simulated write", () => {
  const data = loadDataset("data/seed");
  const removal = { action: "remove", entity: "project", recordId: "prj_nibiru" } as const;
  expect(() => readChange(removal, data)).toThrow(/lineup/);
  expect(() => readChange(removal, data, "all")).toThrow(/lineup/);
  const detached = resultOf({ ...removal, before: null, after: null }, data);
  expect(newProblems(data, detached)).toEqual([expect.stringContaining("lineup")]);
});

it("checks the original series hosts on episodes added below a season", () => {
  const data = loadDataset("data/seed");
  const parentId = "prj_a_fost_o_gluma";
  data.projects.push({ ...data.projects.find((p) => p.id === parentId)!, type: "live_show", id: "prj_season", parentId });
  data.projectTalents.push({ projectId: "prj_season", talentId: "tal_antonia", role: "producer" });
  const after = {
    type: "episode", title: "Season finale", status: "finished", startDate: "2026-03-01",
    parentId: "prj_season", talents: [{ talentId: "tal_inna", role: "guest" }],
  };
  const proposal = { action: "add", entity: "project", after } as const;
  expect(() => readChange(proposal, data)).toThrow(/host of "prj_a_fost_o_gluma"/);
  for (const { projectId, talentId, role } of data.projectTalents) {
    if (projectId === parentId && role === "host") after.talents.push({ talentId, role });
  }
  expect(() => readChange(proposal, data)).not.toThrow();
});
