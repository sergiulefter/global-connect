import { strict as assert } from "node:assert";
import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { LANGS } from "../../i18n/messages";
import { isCompilation } from "../../shared/appearance";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { pitchFacts } from "./pitchFacts";

const seed = loadDataset("data/seed");
const date = "2026-12-27";
const projects = new Map(seed.projects.map(p => [p.id, p]));
const anchor = (anchorId: string) => fillQueryDefaults({ anchorType: "talent", anchorId });

it.each(["tal_nane", "tal_marko_glass", "tal_bvcovia"])("supports the new introduction for %s in the Pitch evidence", anchorId => {
  const query = anchor(anchorId);
  const cards = runEngine(query, seed, date).opportunities;
  const selly = cards[0];
  const other = cards.find(o => o.id === "tal_gheboasa")!;
  expect(selly.id).toBe("tal_selly");
  expect(selly.connectionPaths).toMatchObject([{
    distance: 2, viaTalentId: "tal_albert_nbn", projectIds: ["prj_pol_albert_mama", "prj_bvcovia_dala_dumla"],
  }]);
  expect(other.connectionPaths).toMatchObject([{ distance: null, viaTalentId: null, projectIds: [] }]);
  for (const language of LANGS) {
    const facts = (opportunity: typeof selly) => pitchFacts({ query, opportunity, language, dataVersion: 1 }, seed, date);
    expect(facts(selly)).toContain("Albert NBN has worked with both");
    expect(facts(other)).toContain("no documented link through shared projects");
    expect(facts(other)).not.toContain(projects.get("prj_poligraf_best_of_prieteni")!.title);
  }
});

it("does not turn a series guest into a collaborator of each regular host", () => {
  const ids = ["tal_costel_bojog", "tal_teo_teohari", "tal_vio_dragu"];
  const query = anchor("tal_micutzu");
  for (const collaboration of ["worked_before", "never_worked"] as const) {
    const cards = runEngine({ ...query, collaboration, limit: seed.talents.length }, seed, date).opportunities;
    for (const id of ids) expect(cards.some(o => o.id === id)).toBe(collaboration === "never_worked");
  }
  const [first] = runEngine(anchor(ids[0]), seed, date).opportunities;
  expect(first.connectionPaths).toMatchObject([{
    fromId: "tal_puya", viaTalentId: "tal_mihai_bobonete", projectIds: ["prj_da_bravo_ep_84", "prj_da_bravo_ep_99"],
  }]);
});

// Reconstruct eligibility from credits independently of the Engine index.
// Never send these Pitch inputs to a model.
it.runIf(["1", "json"].includes(process.env.RANKING_AUDIT ?? ""))("checks direct filters, path evidence and both Pitch languages across all Talent Anchors", () => {
  const shared = new Map(seed.talents.map(t => [t.id, new Set<string>()]));
  const casts = new Map<string, Set<string>>();
  for (const p of seed.projects) {
    if (p.status === "proposed" || p.startDate > date || isCompilation(p) || p.type === "festival") continue;
    const parent = p.parentId && projects.get(p.parentId);
    if (p.type === "live_show" && parent && ["festival", "live_show"].includes(parent.type)) continue;
    const cast = new Set(seed.projectTalents.filter(c => c.projectId === p.id &&
      !(p.type === "video_series" && c.role === "guest")).map(c => c.talentId));
    casts.set(p.id, cast);
    for (const a of cast) for (const b of cast) if (a !== b) shared.get(a)!.add(b);
  }
  for (const [id, direct] of shared) {
    const query = anchor(id);
    const all = { ...query, limit: seed.talents.length };
    const cards = runEngine(all, seed, date).opportunities;
    for (const collaboration of ["worked_before", "never_worked"] as const) {
      const actual = runEngine({ ...all, collaboration }, seed, date).opportunities;
      const expected = cards.filter(c => direct.has(c.id) === (collaboration === "worked_before"));
      assert.deepEqual(actual.map(c => c.id), expected.map(c => c.id), id + " " + collaboration);
    }
    for (const [i, opportunity] of cards.entries()) {
      const [path] = opportunity.connectionPaths;
      const from = opportunity.id;
      const context = from + " → " + id;
      const via = path.viaTalentId;
      const indirect = [...shared.get(from)!].some(other => direct.has(other));
      assert.equal(path.distance, direct.has(from) ? 1 : indirect ? 2 : null, context);
      assert.equal(path.fromId, from, context);
      assert.equal(path.toId, id, context);
      assert.equal(path.projectIds.length, path.distance ?? 0, context);
      assert.equal(!!via, path.distance === 2, context);
      const route = via ? [from, via, id] : [from, id];
      path.projectIds.forEach((projectId, j) => {
        const cast = casts.get(projectId);
        assert(cast?.has(route[j]) && cast.has(route[j + 1]), context + " " + projectId);
      });
      if (i >= query.limit) continue;
      for (const language of LANGS) {
        const facts = pitchFacts({ query, opportunity, language, dataVersion: 1 }, seed, date);
        const line = facts.split("\n").find(l => l.startsWith("- connection:"));
        assert(line, context);
        for (const talentId of route) assert(line.includes(seed.talents.find(t => t.id === talentId)!.name), context);
        for (const projectId of path.projectIds) assert(line.includes('"' + projects.get(projectId)!.title + '"'), context);
        if (!path.distance) assert(line.includes("no documented link"), context);
      }
    }
  }
}, 60_000);
