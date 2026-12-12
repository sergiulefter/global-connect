import { expect, it } from "vitest";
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
