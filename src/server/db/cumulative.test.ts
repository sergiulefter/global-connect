import { expect, it } from "vitest";
import { testData } from "../../engine/testData";
import { loadDataset } from "./seedFiles";
import { additions } from "./cumulative";

const data = loadDataset("data/seed");
it("only imports missing rows, treats timestamps as instants and is idempotent", () => {
  const live = structuredClone(data);
  const missing = live.talentSkills.pop();
  live.talents[0].updatedAt = new Date(live.talents[0].updatedAt).toISOString();
  expect(additions(live, data)).toMatchObject({ total: 1, rows: { talentSkills: [missing] } });
  expect(additions(data, data).total).toBe(0);
});

it("rejects drift in a live credit without changing it", () => {
  const live = structuredClone(data);
  live.projectTalents[0].role = live.projectTalents[0].role === "host" ? "lead" : "host";
  expect(() => additions(live, data)).toThrow("projectTalents");
});

it("preserves approved edits and removals when previewing additions with a baseline", async () => {
  const { reconcile } = await import("./cumulative");
  const base = testData({ talents: [{ id: "tal_a", genres: ["gen_a"], unavailable: [["2027-02-10", "2027-02-20"]] }] });
  const live = structuredClone(base);
  live.talents[0].fee = 11111;
  live.unavailability.pop();
  const seed = structuredClone(base);
  seed.unavailability.push({ ...seed.unavailability[0], id: "una_added" });
  const result = reconcile(live, seed, base);
  expect(result.blocked).toBe(false);
  expect(result.review.map((r) => r.kind)).toEqual(["local", "local"]);
  expect(result.merged.talents[0].fee).toBe(11111);
  expect(additions(live, result.merged)).toMatchObject({ total: 1, rows: { unavailability: [{ id: "una_added" }] } });
  expect(reconcile(result.merged, seed, base).merged).toEqual(result.merged);
});

it("flags a changed credit, a missing record and a concurrent edit without applying any", async () => {
  const { reconcile } = await import("./cumulative");
  const live = structuredClone(data);
  const seed = structuredClone(data);
  live.talents[0].fee = 12345;
  seed.talents[0].fee = 98765;
  seed.projectTalents[0].role = data.projectTalents[0].role === "lead" ? "producer" : "lead";
  seed.projects.pop();
  const { blocked, review, merged } = reconcile(live, seed, data);
  expect(blocked).toBe(true);
  expect(review).toEqual([
    expect.objectContaining({ kind: "conflict", fields: ["fee"] }),
    expect.objectContaining({ kind: "withdrawal", table: "projects" }),
    expect.objectContaining({ kind: "correction", fields: ["role"] }),
  ]);
  expect(merged).toEqual(live);
});
