import { describe, expect, it } from "vitest";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults, type QueryInput } from "@/shared/query";
import { runEngine } from "./engine";
import { explainOrder } from "./order";

const data = loadDataset("data/seed");
function search(anchorId: string, extra: QueryInput = {}) {
  const q = fillQueryDefaults({ anchorType: "talent", anchorId, ...extra });
  return runEngine(q, data, "2026-12-28").opportunities;
}

describe("explaining the existing order", () => {
  it("uses the same evidence in either click order without changing a result", () => {
    const [a, b] = search("tal_nane");
    const original = structuredClone([a, b]);
    const result = explainOrder(b, a);
    expect(result).toEqual(explainOrder(a, b));
    expect(result).toMatchObject({
      by: "reach", first: { item: { id: "tal_selly", score: 77 }, reach: 3950000 },
      second: { item: { id: "tal_emaa", score: 77 }, reach: 95000 },
    });
    expect([a, b]).toEqual(original);
  });

  it("counts every member and gives missing values no weight for a tied group", () => {
    const [a, b] = search("tal_nane", { resultType: "groups", groupSize: 3 });
    const withCounts = (o: typeof a, counts: (number | null)[]) => ({
      ...o, score: a.score, reasons: a.reasons, members: o.members.map((m, i) => ({ ...m, reach: counts[i] })),
    });
    const x = withCounts(a, [500, null, 100]), y = withCounts(b, [200, 300, 150]);
    expect(explainOrder(x, y)).toMatchObject({ by: "reach", first: { item: y, reach: 650 }, second: { reach: 600 } });
  });

  it("distinguishes a technical tie from an advantage", () => {
    const [a, b] = search("tal_dan_badea");
    expect(explainOrder(b, a)).toMatchObject({ by: "id", first: { item: a }, second: { item: b } });
  });

  it("distinguishes Global membership alone from a lead that depends on it", () => {
    const [a, b] = search("tal_erika_isac");
    expect(explainOrder(a, b)).toMatchObject({ by: "score", homeOnly: true, homeDecides: true });
    const [c, d] = search("tal_gheboasa");
    expect(explainOrder(c, d)).toMatchObject({ by: "score", homeOnly: false, homeDecides: true });
    const [e, f] = search("tal_selly");
    expect(explainOrder(e, f).homeDecides).toBe(false);
  });

  it("retains neutral points and identifies opposing differences in actual points", () => {
    const projects = search("tal_selly", { resultType: "projects", additionalTalentIds: ["tal_smiley"] });
    const bt = projects.find(o => o.id === "prj_bt_talks")!;
    const fain = projects.find(o => o.id === "prj_fain_si_simplu")!;
    expect(explainOrder(fain, bt)).toMatchObject({
      by: "score", ahead: { reason: { component: "audience", applicable: false, points: 10 },
        other: { applicable: true, points: 2 }, delta: 8 },
    });
    expect(explainOrder(bt, projects[1]).behind).toMatchObject({ reason: { component: "genre" }, delta: -3 });
    expect(explainOrder(projects[2], projects[3])).toMatchObject({ by: "id", first: { reach: 0 } });
  });
});
