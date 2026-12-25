import { expect, it } from "vitest";
import { historySchema, type HistoryFilter } from "../shared/condition";
import { fillQueryDefaults } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

const data = testData({
  talents: ["a", "b", "c", "d", "e"].map(id => ({ id })),
  projects: [
    ...Array.from({ length: 6 }, (_, i) => ({ id: "song" + i, talents: ["a", "b"] })),
    { id: "solo", talents: ["e"] },
    { id: "festival", type: "festival", talents: ["e", "b"] },
    { id: "future", startDate: "2027-01-01", talents: ["a", "e"] },
    { id: "proposal", status: "proposed", talents: ["a", "e"] },
    { id: "movie", type: "film", talents: ["b", "c", "d"], startDate: "2025-01-01" },
  ],
});

function search(filter: HistoryFilter) {
  const history = historySchema.parse({ link: "direct", ...filter });
  return runEngine(fillQueryDefaults({ intent: "facts", condition: { history } }), data, "2026-12-25").facts!;
}

it("counts six recordings with the same partner once, and two partners in one film twice", () => {
  expect(search({ max: 5 }).map(f => f.talentId).sort()).toEqual(["c", "d", "e"]);
  const rows = search({ countBy: "collaborators", max: 5 });
  expect(Object.fromEntries(rows.map(f => [f.talentId, f.collaboratorCount]))).toEqual({ a: 1, b: 3, c: 2, d: 2, e: 0 });
  const a = rows.find(f => f.talentId === "a")!;
  expect(a.credits).toHaveLength(6);
  expect(a.credits.every(c => c.collaborators.length === 1 && c.collaborators[0].talentId === "b")).toBe(true);
  expect(search({ countBy: "collaborators", min: 2, max: 2, from: "2025-01-01" }).map(f => f.talentId).sort()).toEqual(["b", "c", "d"]);
});

it("rejects ambiguous collaborator filters", () => {
  for (const fields of [{}, { link: "lineup" }, { link: "direct", withTalentId: "a" }]) {
    expect(historySchema.safeParse({ countBy: "collaborators", ...fields }).success).toBe(false);
  }
});
