import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema } from "../../shared/api";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { episodeQuestion } from "./interpretEpisodes";
import { unsupportedRequest } from "./interpretSafeguards";

const data = loadDataset("data/seed");
const date = "2026-12-17";

async function lookup(text: string, catalogue = data) {
  const model = fakeModel();
  const result = interpretAnswerSchema.parse(await interpret(text, catalogue, date, model.callModel));
  expect(model.sent).toHaveLength(0);
  expect(result.warnings).toEqual([]);
  return runEngine(result.query, catalogue, date).facts!;
}

it.each([
  "Cine a fost invitat la podcasturile lui Mihai Morar și Cătălin Măruță?",
  "Cine a fost invitat la podcastul lui Mihai Morar și la podcastul lui Cătălin Măruță?",
  "Cine a fost invitat la Fain & Simplu și Acasă la Măruță?",
  "Cine a fost invitat la Fain si Simplu si la Catalin Maruta?",
  "Cine a fost invitat atât la Acasă la Măruță cât și la Fain și Simplu cu Mihai Morar?",
  "Ce invitați au avut în comun Mihai Morar și Cătălin Măruță?",
  "Cine a fost invitat în ambele podcasturi, Fain & Simplu și Acasă la Măruță?",
  "Who has been a guest on both Fain and Simplu and Acasă la Măruță?",
  "Who was a guest on both Fain & Simplu and Acasă la Măruță?",
  "Who was a guest on Mihai Morar's podcast and Cătălin Măruță's podcast?",
  "Which guests appeared on both Mihai Morar’s and Cătălin Măruță’s shows?",
])("requires two independent guest credits for %s", async (text) => {
  const rows = await lookup(text);
  expect(rows.map((r) => r.talentId)).toEqual(["tal_irina_rimes"]);
  expect(rows[0].credits.map((c) => [c.projectId, c.role])).toEqual([["prj_fs_143", "guest"], ["prj_am_12", "guest"]]);
});

it("separates guest requests from any credited appearance and ignores series-level billing", async () => {
  const sample = structuredClone(data);
  const c = sample.projectTalents.find((c) => c.talentId === "tal_irina_rimes" && c.projectId === "prj_fs_143")!;
  c.role = "co_host";
  const text = "Who appeared on both Mihai Morar’s and Cătălin Măruță’s podcasts?";
  expect((await lookup(text, sample))[0].credits.map((c) => c.role)).toEqual(["co_host", "guest"]);
  expect(await lookup(text.replace("appeared", "was a guest"), sample)).toEqual([]);
  sample.projectTalents = sample.projectTalents.filter((row) => row !== c);
  expect(await lookup(text, sample)).toEqual([]);
});

it("preserves platform filters and applies a common date to both episodes", async () => {
  const text = "Cine a fost invitat la Mihai Morar și la Cătălin Măruță";
  expect(await lookup(text + " și are TikTok?")).toEqual([]);
  expect(await lookup(text + " și are Instagram?")).toHaveLength(1);
  expect(await lookup(text + " după 2021?")).toEqual([]);
  expect(await lookup(text + " după 2020?")).toHaveLength(1);
});

it.each([
  "Cine a fost invitat la Micutzu și la Mihai Morar?",
  "Who was a guest on both Fain & Simplu and Mihai Morar's podcast?",
])("asks for the show title when hosts or series cannot identify two distinct shows in %s", async (text) => {
  const answer = await interpret(text, data, date, fakeModel().callModel);
  expect(answer.warnings[0]?.params).toEqual({ reason: "clarify" });
  expect(answer.query.unverified).toEqual([text]);
});

it.each([
  "Cine a fost invitat la Mihai Morar sau la Cătălin Măruță?",
  "Cine a fost invitat la Mihai Morar și la Cătălin Măruță dar nu la Selly?",
  "Who was a guest on both Fain & Simplu and an unknown show?",
  "Among them, who was a guest on both Fain & Simplu and Acasă la Măruță?",
])("leaves other criteria and unknown references to Interpret for %s", (text) => {
  expect(episodeQuestion(text, data)).toBeUndefined();
  expect(unsupportedRequest(text, data)).toBeUndefined();
});
