import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";
import { unsupportedRequest } from "./interpretSafeguards";

const data = loadDataset("data/seed");
const date = "2026-12-17";

it.each([
  "Cu cine s-a înfruntat Albert NBN la Testul Poligraf?",
  "Who faced Albert NBN on Testul Poligraf?",
  "Albert NBN și Speak s-au confruntat la Testul Poligraf?",
  "La Testul Poligraf, Albert NBN și Speak au fost adversari?",
  "S-a confruntat Speak cu Albert NBN?",
  "On Testul Poligraf, did Albert NBN face Speak?",
  "Did Speak go up against Albert NBN?",
  "Were Speak and Albert NBN in the same episode of Testul Poligraf?",
  "Au fost Speak și Albert NBN în același episod din Testul Poligraf?",
])("never substitutes a mutual contact for a pair comparison in %s", async (text) => {
  const model = fakeModel();
  const result = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(0);
  expect(result.warnings[0]?.params).toEqual({ reason: "pair_history" });
  expect(result.query.unverified).toEqual([text]);
});

it.each([
  "Pentru Doar vina ta, cine a produs piesa și videoclipul?",
  "Cine s-a ocupat de producția muzicală și de producția video?",
  "Care e producătorul piesei și al videoclipului?",
  "Who produced both the track and the video for Doar vina ta?",
  "Who was the music video producer?",
  "Who produced the song and its video?",
])("requires separate video production evidence for %s", async (text) => {
  const model = fakeModel();
  const result = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(0);
  expect(result.warnings[0]?.params).toEqual({ reason: "missing_credits" });
  expect(result.query.unverified).toEqual([text]);
});

it.each([
  "Cine a produs piesa și cine a regizat videoclipul?",
  "Who produced the track and directed the video?",
  "Who could produce the music video?",
  "Ar putea fi Albert NBN și Speak adversari la Testul Poligraf?",
  "Would Speak and Albert NBN make good opponents?",
  "Who appeared with both Speak and Albert NBN?",
])("keeps the distinct request available for %s", (text) => {
  expect(unsupportedRequest(text, data)).toBeUndefined();
});

it("requires a guest credit on each named host's show", async () => {
  const text = "Cine a fost invitat atât la Mihai Morar, cât și la Cătălin Măruță?";
  const { query } = await interpret(text, data, date, fakeModel().callModel);
  const rows = runEngine(query, data, date).facts!;
  expect(rows.map((row) => row.talentId)).toEqual(["tal_irina_rimes"]);
  expect(rows[0].credits.map((c) => c.role)).toEqual(["guest", "guest"]);
});

const anchor = { anchorType: "talent", anchorId: "tal_feli" };
const music = { types: ["song", "music_video"], withTalentId: "tal_feli" };
const vocal = { ...music, roles: ["lead", "featured"], withRoles: ["lead", "featured"], status: "finished" };
const platform = { field: "platforms", value: "instagram" };

it.each([
  "Pentru Feli, propune artiști care au cântat o piesă cu Feli și sunt pe Instagram.",
  "For Feli, suggest artists on Instagram who sang a song with Feli, excluding producers.",
])("enforces both performances on the same finished work inside an AND for %s", (text) => {
  const { query } = interpretedSchema(data, text).parse({ ...anchor, condition: { and: [platform, { history: music }] } });
  expect(query.condition).toEqual({ and: [platform, { history: vocal }] });
});

it("does not accept an optional, negated or zero-count credit as proof of performance", () => {
  const schema = interpretedSchema(data, "Suggest artists who sang a song with Feli.");
  for (const condition of [{ not: { history: vocal } }, { or: [platform, { history: vocal }] },
    { history: { ...vocal, min: 0 } }, { history: { ...vocal, max: 0 } }]) {
    expect(schema.safeParse({ ...anchor, condition }).success).toBe(false);
  }
});

it("keeps an explicit alternative and a separate history restriction intact", () => {
  const condition = { or: [{ history: vocal }, { history: { types: ["film"] } }] };
  const schema = interpretedSchema(data, "Suggest artists who sang a song with Feli or worked on a film.");
  expect(schema.parse({ ...anchor, condition }).query.condition).toEqual(condition);
});

it("converts an explicit producer exclusion without dropping featured performers", () => {
  const question = "For Feli, suggest artists who sang a song with Feli, excluding producers.";
  const excluded = { not: { field: "talentTypes", value: "producer" } };
  const output = { ...anchor, condition: { history: { ...music, roles: ["lead"] } }, excludeTalentTypes: ["producer"] };
  const { query } = interpretedSchema(data, question).parse(output);
  expect(query).not.toHaveProperty("excludeTalentTypes");
  expect(query.condition).toEqual({ and: [excluded, { history: vocal }] });
  const creditOnly = "For Feli, suggest artists who sang a song with Feli, excluding mere production credits.";
  expect(interpretedSchema(data, creditOnly).safeParse(output).success).toBe(false);
  expect(interpretedSchema(data, question).safeParse({ ...output, excludeTalentTypes: ["actor"] }).success).toBe(false);
});
