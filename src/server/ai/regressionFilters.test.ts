import { expect, it } from "vitest";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { inspectQuestion } from "./regressionArchive";
import { scoreFilter } from "./regressionFilters";
import { localRegression } from "./regressionLocal";

const data = loadDataset("data/seed");
const date = "2026-12-26";
const request = localRegression({ data, dataVersion: 11, pendingProposalCount: 0 }, date, false);

it("checks release eligibility and ordering even when the visible people happen to agree", async () => {
  const text = "For Feli, find artists with two songs already released.";
  const item = { id: "reguli-teste-80", text, family: "history", reference: fillQueryDefaults({}) };
  const model = fakeModel({ anchorType: "talent", anchorId: "tal_feli", talentTypes: ["singer"],
    condition: { history: { types: ["song", "music_video"], min: 2, withTalentId: "tal_feli" } } });
  const row = await inspectQuestion(item, (path, body) => path.endsWith("interpret")
    ? interpret(text, data, date, model.callModel) : request(path, body), 11);
  const score = () => scoreFilter(row, 0, data, date).pass;
  expect(score()).toBe(true);
  row.parsed.query.talentTypes = [];
  expect(score()).toBe(false);
  row.parsed.query.talentTypes = ["singer"];
  row.answer!.opportunities.reverse();
  expect(score()).toBe(false);
  row.answer!.opportunities.reverse();
  row.answer!.opportunities[0].score--;
  expect(score()).toBe(false);
});

it("fails an otherwise correct ranking when a position is not filled by a distinct Talent", async () => {
  const text = "Find a pair, one must sing live and the other must improvise.";
  const item = { id: "reguli-teste-134", text, family: "groups", reference: fillQueryDefaults({}) };
  const model = fakeModel({ resultType: "groups", groupConditions: ["skl_live_singing", "skl_improvisation"].map(value =>
    ({ count: 1, operator: "at_least", condition: { field: "skillIds", value } })) });
  const row = await inspectQuestion(item, (path, body) => path.endsWith("interpret")
    ? interpret(text, data, date, model.callModel) : request(path, body), 11);
  expect(scoreFilter(row, 0, data, date).pass).toBe(true);
  const positions = row.answer!.opportunities[0].positionTalentIds!;
  positions[1] = positions[0];
  expect(scoreFilter(row, 0, data, date)).toMatchObject({ pass: false, results: true, evidence: false });
});
