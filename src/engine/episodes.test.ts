import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import type { HistoryFilter } from "../shared/condition";
import { fillQueryDefaults } from "../shared/query";
import { connectionPath } from "./connection";
import { runEngine } from "./engine";
import { hasExperience } from "./experience";
import { indexData } from "./indexData";
import { testData } from "./testData";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const index = indexData(data, date);
const show = "prj_testul_poligraf";
const archive = "prj_poligraf_best_of_prieteni";
const albert = "tal_albert_nbn";
const facts = (history: HistoryFilter) =>
  runEngine(fillQueryDefaults({ intent: "facts", condition: { history } }), data, date).facts!;
const guests = (projectId: string, withTalentId: string) =>
  facts({ projectId, scope: "tree", roles: ["guest"], withTalentId, withRoles: ["guest"] });

it("keeps all compilation credits while requiring an actual episode for direct work", () => {
  const rows = facts({ projectId: archive });
  expect(rows.map((r) => r.talentId)).toEqual([albert, "tal_gheboasa", "tal_selly", "tal_speak"]);
  for (const { credits } of rows) {
    expect(credits).toMatchObject([{ appearanceOnly: "compilation", collaborators: [] }]);
    expect(credits[0].sources).toHaveLength(1);
  }
  expect(facts({ projectId: archive, link: "direct" })).toEqual([]);
  expect(facts({ projectId: archive, types: ["episode"] })).toEqual([]);
  expect(guests(show, albert)).toEqual([]);
  for (const id of ["tal_gheboasa", "tal_speak"]) {
    expect(index.sharedProjects(albert, id)).toEqual([]);
    const path = connectionPath(albert, id, index);
    expect(path.distance).toBe(2);
    expect(path.projectIds).not.toContain(archive);
    expect(facts({ withTalentId: id, link: "direct" }).some((r) => r.talentId === albert)).toBe(false);
  }
  expect(facts({ projectId: show, types: ["episode"], withTalentId: albert })
    .map((r) => [r.talentId, r.credits.length])).toEqual([["tal_selly", 3]]);
});

it("removes precisely the ten guest pairs supported only by a montage or series roster", () => {
  const lost = new Set<string>();
  for (const project of data.projects) {
    if (project.type !== "video_series" && project.type !== "episode") continue;
    const ids = [...index.talentsOn(project.id)].filter((id) => index.creditRole(project.id, id) === "guest");
    for (const a of ids) for (const b of ids) {
      if (a >= b) continue;
      const parent = project.parentId ?? project.id;
      if (!guests(parent, a).some((r) => r.talentId === b)) lost.add(a + "+" + b);
    }
  }
  expect(lost.size).toBe(10);
  expect(guests("prj_fain_si_simplu", "tal_smiley").map((r) => r.talentId))
    .toEqual(["tal_alex_velea", "tal_connect_r"]);
  expect(index.sharedProjects("tal_smiley", "tal_alex_velea")).toContain("prj_combinatia");
});

it("counts editions once and preserves series-only guests without inventing a host encounter", () => {
  const history: HistoryFilter = { projectId: "prj_da_bravo_bobonete", roles: ["guest"], scope: "tree" };
  expect(facts({ ...history, min: 2 }).map((r) => r.talentId)).toEqual(["tal_catalin_bordea"]);
  const one = facts({ ...history, min: 1, max: 1 }).find((r) => r.talentId === "tal_micutzu");
  expect(one?.credits).toMatchObject([{ type: "episode" }]);
  const series = { ...history, projectId: "prj_intre_showuri" };
  expect(facts(series)).toMatchObject([{ talentId: "tal_micutzu", credits: [{ appearanceOnly: "series_guest" }] }]);
  expect(facts({ ...series, withTalentId: "tal_teo_teohari" })).toEqual([]);
  expect(facts({ ...series, types: ["episode"] })).toEqual([]);
  expect(facts({ ...series, max: 0 }).map((r) => r.talentId)).not.toContain("tal_micutzu");
});

it("keeps both returning-guest policies and classifies a compilation by Source across imports", () => {
  const sample = testData({
    talents: ["a", "b", "c", "d"].map((id) => ({ id })),
    projects: [
      { id: "series", type: "video_series", talents: [["a", "host"], ["b", "host"], "c"] },
      { id: "clip", parentId: "series", type: "episode", talents: ["a", "d"] },
    ],
  });
  sample.projects[1].source = index.project(archive).source;
  const local = indexData(sample, date);
  expect(local.sharedProjects("a", "b")).toEqual(["series"]);
  expect(local.sharedProjects("a", "c")).toEqual([]);
  expect(local.sharedProjects("a", "d")).toEqual([]);
  expect(hasExperience("d", "episode", null, local)).toBe(false);
  const query = fillQueryDefaults({ anchorType: "project", anchorId: "series" });
  expect(runEngine(query, sample, date).opportunities).toEqual([]);
  sample.projects[0].returningGuests = true;
  expect(runEngine(query, sample, date).opportunities.map((o) => o.id).sort()).toEqual(["c", "d"]);
  sample.projects[1].source = "https://example.com/episode";
  sample.projects[1].title = "Best Of";
  expect(indexData(sample, date).sharedProjects("a", "d")).toEqual(["clip"]);
});

it("keeps all 35 previous guests out of single and group casting", () => {
  const past = facts({ projectId: show, roles: ["guest"], types: ["episode"] }).map((r) => r.talentId);
  expect(past).toHaveLength(35);
  for (const resultType of ["people", "groups"] as const) {
    const query = fillQueryDefaults({ anchorType: "project", anchorId: show, roles: ["guest"], resultType });
    const cards = runEngine({ ...query, limit: 10000 }, data, date).opportunities;
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.some((o) => o.members.some((m) => past.includes(m.id)))).toBe(false);
  }
});

it.each(["tal_nane", "tal_marko_glass", "tal_bvcovia"])("ranks Selly first for %s", (anchorId) => {
  const query = fillQueryDefaults({ anchorType: "talent", anchorId });
  expect(runEngine(query, data, date).opportunities[0]).toMatchObject({ id: "tal_selly", score: 77 });
});
