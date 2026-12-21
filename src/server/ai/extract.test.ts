import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "../../engine/testData";
import type { ActiveData } from "../../shared/activeData";
import { readSeedFiles } from "../db/seedFiles";
import { AI_SOURCE, extract } from "./extract";
import { EXTRACT_INSTRUCTIONS, extractSystemMessage } from "./extractPrompt";
import { fakeModel } from "./fakeModel";
import { interpretSystemMessage } from "./interpretPrompt";

// Extract with a model that is a list of answers: what becomes a Proposal,
// what is dropped, what goes back to the model.

const seed = readSeedFiles(join(process.cwd(), "data", "seed"));
const TODAY = "2026-12-13";
const stamp = { source: "test", updatedAt: "2026-12-01T00:00:00Z" };
const TANASE = "tal_george_tanase";
const data = {
  ...seed,
  unavailability: [
    ...seed.unavailability,
    { id: "una_past", talentId: TANASE, startDate: "2026-11-01", endDate: "2026-12-12", reason: null, ...stamp },
    { id: "una_now", talentId: TANASE, startDate: "2026-12-01", endDate: "2026-12-13", reason: null, ...stamp },
    { id: "una_later", talentId: TANASE, startDate: "2027-03-01", endDate: "2027-03-05", reason: null, ...stamp },
  ],
  restrictions: [{ id: "res_one", talentAId: "tal_antonia", talentBId: "tal_smiley", reason: "dispută", ...stamp }],
};
const STEP_4 = "George Tănase nu este disponibil în următoarele două luni.";
const HOSTS = [{ talentId: "tal_micutzu", role: "host" }, { talentId: "tal_catalin_bordea", role: "host" }];
const step4 = { kind: "add_unavailability", reason: STEP_4, talentId: TANASE, startDate: "2026-12-13", endDate: "2027-02-13", note: null };
const run = (changes: object[], language: "ro" | "en" = "ro", active: ActiveData = data) => {
  const model = fakeModel({ changes }, { changes });
  return extract(STEP_4, language, active, TODAY, model.callModel).then((drafts) => ({ drafts, model }));
};
const codeOf = (promise: Promise<unknown>) => promise.then(() => "no error", (error: { code?: string }) => error.code);

describe("Extract: the prompt", () => {
  const system = extractSystemMessage(data, TODAY);

  it("starts with the part that never changes, then the lists and dates of Interpret; the text is last in the user message", async () => {
    expect(system.startsWith(EXTRACT_INSTRUCTIONS)).toBe(true);
    const interpret = interpretSystemMessage(data, TODAY);
    // The month table at the end is for Interpret alone.
    const shared = interpret.slice(interpret.indexOf("# Lists"), interpret.indexOf("\n\n# Month table"));
    expect(system.endsWith(shared)).toBe(true);
    expect(system).toContain("next 2 months | 2026-12-13 | 2027-02-13");
    const { model } = await run([]);
    expect(model.sent[0].system).toBe(system);
    expect(model.sent[0].user).toBe(`Write in Romanian. Text: ${STEP_4}`);
    expect(system).not.toContain(STEP_4);
  });

  it("holds what every prompt must: one JSON object, the fields and values, ids only from the lists, two examples", () => {
    expect(EXTRACT_INSTRUCTIONS).toContain("Answer with one JSON object only");
    for (const kind of ["add_unavailability", "remove_unavailability", "edit_talent", "add_talent", "remove_talent", "add_project", "add_restriction", "remove_restriction"]) {
      expect(EXTRACT_INSTRUCTIONS).toContain(`- ${kind}:`);
    }
    expect(EXTRACT_INSTRUCTIONS).toContain("Use only ids from the lists below, copied exactly");
    expect(EXTRACT_INSTRUCTIONS).toContain("Write in Romanian. Text:");
    expect(EXTRACT_INSTRUCTIONS).toContain("Write in English. Text:");
    expect(EXTRACT_INSTRUCTIONS).not.toContain("tal_george_tanase");
    expect(EXTRACT_INSTRUCTIONS).toContain("A person who becomes external also moves to the Division of the external collaborators");
  });

  it("is the job extract: the fast model", async () => {
    expect((await run([])).model.sent[0].model).toBe("fast");
  });
});

describe("Extract: from changes to Proposals", () => {
  it("demo step 4: one Proposal with before, after, the fixed Source, the reason and the summary", async () => {
    const { drafts, model } = await run([step4]);
    expect(drafts).toEqual([
      {
        action: "add", entity: "unavailability", recordId: null, before: null,
        after: { talentId: TANASE, startDate: "2026-12-13", endDate: "2027-02-13", reason: null },
        summary: "Se adaugă o perioadă de indisponibilitate pentru George Tănase: 13 dec. 2026 – 13 feb. 2027.",
        source: AI_SOURCE, reason: STEP_4, origin: "ai",
      },
    ]);
    expect(AI_SOURCE).toBe("AI, from text entered by the marketing team");
    expect(model.sent).toHaveLength(1);
  });

  it("an empty list is a valid answer", async () => {
    expect((await run([])).drafts).toEqual([]);
  });

  it("remove_unavailability: one Proposal per period of the Talent that ends today or later", async () => {
    const reason = "George Tănase e din nou disponibil.";
    const model = fakeModel({ changes: [{ kind: "remove_unavailability", reason, talentId: TANASE }] });
    const drafts = await extract(reason, "ro", data, TODAY, model.callModel);
    expect(drafts.map((d) => [d.action, d.entity, d.recordId])).toEqual([["remove", "unavailability", "una_now"], ["remove", "unavailability", "una_later"]]);
    expect((await run([{ kind: "remove_unavailability", reason: "x", talentId: "tal_antonia" }])).drafts).toEqual([]);
  });

  it("edit_talent: one field, with the value now in before; the summary in the language asked", async () => {
    const priced = testData({ talents: [{ id: "tal_costi_max", fee: 1500 }] });
    priced.talents[0].name = "Costi Max";
    const { drafts } = await run([{ kind: "edit_talent", reason: "Costi Max asks 8000.", talentId: "tal_costi_max", field: "fee", value: 8000 }], "en", priced);
    expect(drafts[0]).toMatchObject({ action: "edit", entity: "talent", recordId: "tal_costi_max", before: { fee: 1500 }, after: { fee: 8000 }, summary: "Changes Costi Max: Fee: €1,500 → €8,000." });
  });

  it("add_restriction and remove_restriction, whichever Talent is named first", async () => {
    const added = await run([{ kind: "add_restriction", reason: "Nu apar împreună.", talentAId: "tal_smiley", talentBId: "tal_inna", note: null }]);
    expect(added.drafts[0].after).toEqual({ talentAId: "tal_inna", talentBId: "tal_smiley", reason: "Nu apar împreună." });
    const removed = await run([{ kind: "remove_restriction", reason: "Pot apărea împreună.", talentAId: "tal_smiley", talentBId: "tal_antonia" }]);
    expect(removed.drafts.map((d) => [d.action, d.recordId])).toEqual([["remove", "res_one"]]);
  });

  it("add_talent, remove_talent and add_project", async () => {
    const { drafts } = await run([
      { kind: "add_talent", reason: "Avem un artist nou.", name: "Maria Test", type: "singer", divisionId: "div_global_records" },
      { kind: "remove_talent", reason: "Pleacă.", talentId: "tal_costi_max" },
      { kind: "add_project", reason: "Un episod nou.", title: "Episod nou", type: "episode", parentId: "prj_a_fost_o_gluma", status: "proposed", startDate: "2027-03-01", talents: [...HOSTS, { talentId: TANASE, role: "guest" }] },
    ]);
    expect(drafts.map((d) => [d.action, d.entity, d.recordId])).toEqual([["add", "talent", null], ["remove", "talent", "tal_costi_max"], ["add", "project", null]]);
    expect(drafts[0].after).toMatchObject({ name: "Maria Test", isExternal: false, fee: null });
    expect(drafts[2].after).toMatchObject({ parentId: "prj_a_fost_o_gluma", budget: null, talents: [...HOSTS, { talentId: TANASE, role: "guest" }] });
  });
});

describe("Extract: what is dropped and what goes back to the model", () => {
  it("a change that points to a record that does not exist is dropped; the others stay", async () => {
    const { drafts, model } = await run([
      { ...step4, talentId: "tal_invented" },
      { kind: "edit_talent", reason: "x", talentId: "tal_invented", field: "fee", value: 1 },
      { kind: "edit_talent", reason: "x", talentId: "tal_costi_max", field: "divisionId", value: "div_invented" },
      { kind: "remove_talent", reason: "x", talentId: "tal_invented" },
      { kind: "remove_restriction", reason: "x", talentAId: "tal_inna", talentBId: "tal_smiley" },
      step4,
    ]);
    expect(drafts).toHaveLength(1);
    expect(drafts[0].after).toMatchObject({ talentId: TANASE });
    expect(model.sent).toHaveLength(1);
  });

  it("a value that is already set, and a new Talent whose name is taken, are dropped", async () => {
    const priced = testData({ talents: [{ id: "tal_costi_max", fee: 1500 }, { id: "tal_antonia" }] });
    priced.talents[1].name = "Antonia";
    const { drafts } = await run([
      { kind: "edit_talent", reason: "x", talentId: "tal_costi_max", field: "fee", value: 1500 },
      { kind: "add_talent", reason: "x", name: "Antonia", type: "singer", divisionId: "div_a" },
    ], "ro", priced);
    expect(drafts).toEqual([]);
  });

  it("a change that is not well formed goes back to the model once, then is ai_invalid_output", async () => {
    const wrong = [
      [{ ...step4, endDate: "2026-12-01" }],
      [{ ...step4, kind: "make_unavailable" }],
      [{ ...step4, extra: true }],
      [{ kind: "edit_talent", reason: "x", talentId: "tal_costi_max", field: "fee", value: "8000" }],
      [{ kind: "edit_talent", reason: "x", talentId: "tal_costi_max", field: "salary", value: 8000 }],
      [{ kind: "remove_talent", talentId: "tal_antonia" }],
    ];
    for (const changes of wrong) {
      const model = fakeModel({ changes }, { changes });
      expect(await codeOf(extract(STEP_4, "ro", data, TODAY, model.callModel))).toBe("ai_invalid_output");
      expect(model.sent).toHaveLength(2);
    }
    const model = fakeModel({ changes: wrong[0] }, { changes: [step4] });
    expect(await extract(STEP_4, "ro", data, TODAY, model.callModel)).toHaveLength(1);
    expect(model.sent[1].user).toContain("changes.0 (add_unavailability): after.endDate");
  });

  it("an answer that is not the object asked for is refused", async () => {
    const model = fakeModel({ proposals: [] }, "no changes");
    expect(await codeOf(extract(STEP_4, "ro", data, TODAY, model.callModel))).toBe("ai_invalid_output");
  });
});

it.each([
  "George Tănase este din nou disponibil doar pe 1 martie 2027.",
  "George Tănase e disponibil din nou mâine.",
  "George Tănase is available again on Friday.",
  "George Tănase is available again?",
  "George Tănase is available again. Only on Friday.",
  "INNA este din nou disponibilă.",
])("does not erase full periods when the source says %s", async (source) => {
  const model = fakeModel({ changes: [
    { kind: "remove_unavailability", reason: "George Tănase is available again.", talentId: TANASE },
    { kind: "edit_talent", reason: "Costi Max asks 8000.", talentId: "tal_costi_max", field: "fee", value: 8000 },
  ] });
  const drafts = await extract(source + " Costi Max asks 8000.", "en", data, TODAY, model.callModel);
  expect(drafts.map((d) => d.action)).toEqual(["edit"]);
});

it("accepts a separate, unrestricted English return to availability", async () => {
  const reason = "George Tanase is available again.";
  const model = fakeModel({ changes: [{ kind: "remove_unavailability", reason, talentId: TANASE }] });
  const drafts = await extract("Other news. " + reason, "en", data, TODAY, model.callModel);
  expect(drafts.map((d) => d.recordId)).toEqual(["una_now", "una_later"]);
});

it.each(["INNA este din nou disponibilă doar pe 10 februarie.", "INNA is available on February 10."])(
  "does not invert a partial return into a new blocked date for %s", async (source) => {
    const model = fakeModel({ changes: [{ ...step4, talentId: "tal_inna", startDate: "2027-02-10", endDate: "2027-02-10" }] });
    expect(await extract(source, "ro", data, TODAY, model.callModel)).toEqual([]);
  },
);
