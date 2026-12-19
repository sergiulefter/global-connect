import { expect, it } from "vitest";
import { loadDataset } from "../db/seedFiles";
import { interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");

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
