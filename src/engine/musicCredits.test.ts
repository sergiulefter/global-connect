import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import type { HistoryFilter } from "../shared/condition";
import { parseQuery } from "../shared/query";
import { runEngine } from "./engine";

const data = loadDataset("data/seed");
function facts(history: HistoryFilter) {
  const input = parseQuery({ intent: "facts", condition: { history } });
  if (!input.success) throw new Error(input.issues.join(", "));
  const result = runEngine(input.query, data, "2026-12-16");
  expect(result.warnings).toEqual([]);
  return result.facts!.map((f) => f.talentId).sort();
}

it("retrieves MIRA's credited co-leads on finished music videos", () => {
  expect(facts({ types: ["music_video"], status: "finished", roles: ["lead"], withTalentId: "tal_mira" }))
    .toEqual(["tal_bvcovia", "tal_mario_fresh", "tal_rares"]);
});

it("finds two credited music videos with The Motans in opposite billing positions", () => {
  expect(facts({ types: ["music_video"], roles: ["lead", "featured"], withTalentId: "tal_the_motans",
    withRoles: ["lead", "featured"], min: 2, to: "2019-04-02" })).toEqual(["tal_delia"]);
});

it("distinguishes music production from direction on Rămâi", () => {
  expect(facts({ projectId: "prj_delia_ramai", roles: ["producer"] })).toEqual(["tal_sickotoy"]);
  expect(facts({ projectId: "prj_delia_ramai", roles: ["director"] })).toEqual(["tal_bogdan_paun"]);
});

it("does not turn a writing credit into a performance on Dorul or Du-te, dorule", () => {
  expect(facts({ projectId: "prj_puya_dorul", roles: ["featured"] })).toEqual(["tal_andra"]);
  expect(facts({ projectId: "prj_feli_du_te_dorule", roles: ["lead", "featured"] })).toEqual(["tal_feli"]);
});

it("keeps the production credit on Semne separate from the featured Talent", () => {
  expect(facts({ projectId: "prj_connect_r_semne", roles: ["producer"] })).toEqual(["tal_paul_iorga"]);
  expect(facts({ projectId: "prj_connect_r_semne", roles: ["featured"] })).toEqual(["tal_andra"]);
});

it("does not credit a co-writer as a vocalist on Nota de plată", () => {
  expect(facts({ projectId: "prj_the_motans_nota_de_plata", roles: ["lead", "featured"] }))
    .toEqual(["tal_inna", "tal_the_motans"]);
});

it("distinguishes co-billing on ROCKSTAR from the featured credit on Penthouse", () => {
  expect(facts({ projectId: "prj_petre_stefan_rockstar", withTalentId: "tal_petre_stefan", roles: ["lead"] }))
    .toEqual(["tal_albert_nbn"]);
  expect(facts({ projectId: "prj_petre_stefan_penthouse", withTalentId: "tal_petre_stefan", roles: ["featured"] }))
    .toEqual(["tal_albert_nbn"]);
});

const episodes: HistoryFilter = { projectId: "prj_da_bravo_bobonete", scope: "descendants",
  types: ["episode"], roles: ["guest"], status: "finished" };

it("counts distinct finished DA BRAVO episodes without the parent credit", () => {
  expect(facts({ ...episodes, min: 2 })).toEqual(["tal_catalin_bordea"]);
});
it("separates the host from guests of episode 99", () => {
  expect(facts({ projectId: "prj_da_bravo_ep_99", roles: ["host"] })).toEqual(["tal_mihai_bobonete"]);
  expect(facts({ projectId: "prj_da_bravo_ep_99", roles: ["guest"] })).toEqual(["tal_costel_bojog", "tal_vio_dragu"]);
});
it("uses the publication year for DA BRAVO guest history", () => {
  expect(facts({ ...episodes, from: "2024-01-01", to: "2024-12-31" })).toEqual(["tal_micutzu", "tal_puya"]);
});
it("does not turn a podcast appearance into a musical credit", () => {
  expect(facts({ types: ["music_video","song"], withTalentId: "tal_mihai_bobonete" })).toEqual([]);
});

it("counts separate Fain & Simplu guest episodes", () => {
  expect(facts({...episodes,projectId:"prj_fain_si_simplu",min:2})).toEqual(["tal_connect_r"]);
});
it("counts two Selly interviews at Acasă la Măruță", () => {
  expect(facts({...episodes,projectId:"prj_acasa_la_maruta",min:2})).toEqual(["tal_selly"]);
});
it("does not turn a mention of INNA into a guest credit", () => {
  expect(facts({projectId:"prj_fs_299",roles:["guest"]})).toEqual(["tal_deliric"]);
});
it("keeps all three guests in the same episode", () => {
  expect(facts({projectId:"prj_fs_292",roles:["guest"]})).toEqual(["tal_alex_velea","tal_connect_r","tal_smiley"]);
});
it("does not place Speak in the Albert NBN episode", () => {
  expect(facts({projectId:"prj_pol_albert_badd",roles:["guest"]})).toEqual(["tal_albert_nbn"]);
});
