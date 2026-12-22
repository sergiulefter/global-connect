import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema, pitchBodySchema } from "../../shared/api";
import { type Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { pitchFacts } from "./pitchFacts";

const data = loadDataset("data/seed");
const today = "2026-12-22";
const year = { from: "2025-01-01", to: "2025-12-31" };
const only = "Vreau doi artiști care au cântat împreună dar doar în 2025";
const combined = "Vreau un duo care a cântat împreună dar nu a fost împreună la podcast în 2025";

async function ask(text: string, current?: Query) {
  // A plausible per-person answer was the original failure. It must not be used.
  const model = fakeModel({ resultType: "groups", condition: { history: { ...year, types: ["song"] } } });
  const reply = interpretAnswerSchema.parse(await interpret(text, data, today, model.callModel, undefined, current));
  expect(model.sent).toHaveLength(0);
  return reply;
}

// Check actual credits independently of the Engine's pair tables.
function shared(ids: string[]) {
  return data.projects.filter(p => p.status !== "proposed" && p.startDate <= today &&
    ["song", "music_video"].includes(p.type) && ids.every(id => data.projectTalents.some(c =>
      c.talentId === id && c.projectId === p.id && ["lead", "featured"].includes(c.role))));
}

it("requires a real shared performance and distinguishes only in 2025 from in 2025", async () => {
  const { query } = await ask(only);
  expect(query).toEqual((await ask("Find two artists who sang together only in 2025.")).query);
  expect(query.pairHistory).toEqual([{ kind: "performance", mode: "worked_before", period: { ...year, only: true } }]);
  expect(query.periodStart).toBeNull();
  const exclusive = runEngine(query, data, today).opportunities;
  expect(exclusive.length).toBeGreaterThan(0);
  for (const o of exclusive) {
    const credits = shared(o.members.map(m => m.id));
    expect(credits.length).toBeGreaterThan(0);
    expect(credits.every(p => p.startDate.startsWith("2025"))).toBe(true);
    expect(credits.map(p => p.id)).toContain(o.pairEvidence![0].credits[0].projectId);
  }
  const ordinary = (await ask("Caut doi artisti care au cantat impreuna in 2025")).query;
  const duo = "tal_albert_nbn+tal_petre_stefan";
  expect(exclusive.map(o => o.id)).not.toContain(duo);
  expect(runEngine(ordinary, data, today).opportunities.map(o => o.id)).toContain(duo);
});

it("limits only the podcast exclusion and passes that boundary to Pitch", async () => {
  const { query } = await ask(combined);
  expect(query).toEqual((await ask("Find a duo who sang together but didn't do a podcast together in 2025.")).query);
  expect(query.pairHistory).toEqual([{ kind: "performance", mode: "worked_before" },
    { kind: "podcast", mode: "never_worked", period: year }]);
  const cards = runEngine(query, data, today).opportunities;
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    expect(shared(card.members.map(m => m.id)).length).toBeGreaterThan(0);
    expect(card.pairEvidence![1]).toEqual({ kind: "podcast", period: year, credits: [] });
  }
  const facts = pitchFacts(pitchBodySchema.parse({ query, opportunity: cards[0], language: "ro", dataVersion: 9 }), data, today);
  expect(facts).toContain("No shared podcast credit in the catalogue from 2025-01-01 through 2025-12-31");
});

it("keeps the existing year and scoring preference when adding an independent exclusion", async () => {
  const start = await ask("Find a trio who sang together between 2023 and 2024. I prefer proven chemistry");
  const next = await ask("Fără podcast împreună în 2025", start.query);
  expect(next.query).toMatchObject({ groupSize: 3, connectionPreference: "proven", pairHistory: [
    { kind: "performance", period: { from: "2023-01-01", to: "2024-12-31" } },
    { kind: "podcast", period: year },
  ] });
  expect((await ask("În 2024", next.query)).query.unverified).toHaveLength(1);
  expect((await ask("Only in 2025", start.query)).query.pairHistory![0].period).toEqual({ ...year, only: true });
});

it.each([
  ["Find a duo who sang together last year", year],
  ["Vreau un duo care a cântat împreună după 2024", { from: year.from }],
  ["Find two singers who did not sing together before 2026", { to: year.to }],
])("interprets the historical window of %s", async (text, period) => {
  expect((await ask(text)).query.pairHistory![0].period).toEqual(period);
});

it.each([
  "Vreau doi artiști care au cântat împreună doar în vara lui 2025",
  "Find a pair of singers who toured and sang together after 2025",
  "Find a duo who sang together between 2025 and 2022",
  "Find two artists who sang together in 2025 or 2023",
  "Cu ce artistă ar putea Smiley să scoată prima lor piesă împreună în 2028?",
])("pauses instead of losing a qualifier in %s", async text => {
  const result = await ask(text);
  expect(result.query.unverified).toEqual([text]);
  expect(result.warnings[0]).toMatchObject({ code: "out_of_scope", params: { reason: "pair_period" } });
});

it("retains both dated and undated rules when the user asks for internal artists", async () => {
  const { query } = await ask(combined);
  for (const text of ["Only internal artists.", "Doar artiști din grup."]) {
    expect((await ask(text, query)).query).toEqual({ ...query, includeExternal: false, talentTypes: ["singer"] });
  }
});

it("scopes shared podcast episodes independently of the partner's solo appearances", async () => {
  const { query } = await ask("Caut doi oameni care au fost la același podcast în 2025");
  expect(query).toEqual((await ask("Find two people who appeared on the same podcast in 2025")).query);
  expect(query.pairHistory).toEqual([{ kind: "podcast", mode: "worked_before", period: year }]);
});

it("keeps dated pair rules on model-based refinements, but not a fresh factual question", async () => {
  const { query } = await ask(combined);
  const model = fakeModel({ mode: "refine", platforms: ["instagram"] });
  const reply = await interpret("Also require Instagram.", data, today, model.callModel, undefined, query);
  expect(reply.query).toEqual({ ...query, platforms: ["instagram"] });
  expect(model.sent[0].user).toContain('"resultType":"groups"');
  expect(model.sent[0].user).toContain('"groupSize":2');
  expect(model.sent[0].user).not.toContain("pairHistory");
  const next = fakeModel({ mode: "new", projectFacts: { kind: "songs", talentId: "tal_delia", from: year.from, to: year.to } });
  const facts = await interpret("Pe ce piese a cântat Delia în 2025?", data, today, next.callModel, undefined, query);
  expect(facts.query.pairHistory).toBeUndefined();
  expect(facts.query.projectFacts?.from).toBe(year.from);
});
