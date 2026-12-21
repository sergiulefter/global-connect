import { expect, it } from "vitest";
import { loadDataset } from "./seedFiles";
import { seedDifferences } from "./seedParity";

const seed = loadDataset("data/seed");

it("accepts PostgreSQL timestamps and arbitrary row order without changing the snapshots", () => {
  const store = structuredClone(seed);
  store.projectTalents.reverse();
  store.talents[0].updatedAt = new Date(store.talents[0].updatedAt).toISOString();
  expect(seedDifferences(seed, store)).toEqual([]);
  expect(store.projectTalents[0]).toEqual(seed.projectTalents.at(-1));
});

it("flags extra credits and corrections even when the Talent counts agree", () => {
  const store = structuredClone(seed);
  store.talents[0].name += " changed";
  store.projectTalents.push(store.projectTalents[0]);
  expect(seedDifferences(seed, store)).toEqual(expect.arrayContaining([
    { table: "talents", expected: seed.talents.length, actual: seed.talents.length },
    { table: "projectTalents", expected: seed.projectTalents.length, actual: seed.projectTalents.length + 1 },
  ]));
});
