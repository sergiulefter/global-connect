import { expect, it } from "vitest";
import { catalogueReport, reviewCredits } from "./catalogueReport";
import { loadDataset } from "./seedFiles";

const data = loadDataset("data/seed");
const date = "2026-12-17";

it("reports potential aliases, duplicate titles and missing credits without changing rows", () => {
  const sample = structuredClone(data);
  const [a, b] = sample.talents;
  b.name = a.name.toUpperCase() + "!";
  const [x, y] = sample.projects.filter((p) => p.status === "finished");
  y.title = x.title + ".";
  sample.projectTalents = sample.projectTalents.filter((r) => r.projectId !== y.id);
  const result = reviewCredits(sample, date);
  expect(result.similarTalents).toContainEqual([a.id, b.id]);
  expect(result.similarProjects).toContainEqual([x.id, y.id]);
  expect(result.missingCredits).toContain(y.id);
  expect(b.name).not.toEqual(a.name);
});

it("compares all baseline rankings, factual results and musical evidence", () => {
  const sample = structuredClone(data);
  sample.talentSkills = sample.talentSkills.filter((r) => r.skillId !== "skl_interviewing");
  const report = catalogueReport(data, sample, date);
  expect(report.consistency.missingSkills).toEqual([]);
  expect(report.factsChecked).toBe(90);
  expect(report.rankingsChecked).toBe(data.talents.length);
  expect(report.changedFacts[0]).toMatchObject({ number: 1, after: [] });
  expect(report.pitch.before).toBeGreaterThan(0);
  expect(report.pitch.lost).toEqual([]);
});
