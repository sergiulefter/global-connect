import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSeedFiles } from "../db/seedFiles";
import { extract, extractFromStore } from "./extract";
import { fakeModel } from "./fakeModel";

// Extract after review: the reason is one sentence, a change keeps the
// rules of the Dataset, and what Active Data lost while the model was
// writing does not become a Proposal.

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const TODAY = "2026-12-13";
const TEXT = "Costi Max cere acum 8000 pe proiect.";
const fee = { kind: "edit_talent", reason: TEXT, talentId: "tal_costi_max", field: "fee", value: 8000 };
const codeOf = (promise: Promise<unknown>) => promise.then(() => "no error", (error: { code?: string }) => error.code);

describe("Extract: the reason is one sentence", () => {
  it("a reason of several sentences goes back to the model once, in Romanian and in English", async () => {
    const three = "Costi Max cere mai mult. Acum vrea 8000. Așa a spus managerul.";
    const model = fakeModel({ changes: [{ ...fee, reason: three }] }, { changes: [fee] });
    expect(await extract(TEXT, "ro", data, TODAY, model.callModel)).toHaveLength(1);
    expect(model.sent[1].user).toContain("changes.0.reason: 3 sentences; write one sentence");
    const twice = { changes: [{ ...fee, reason: "Costi Max asks for more. He now wants 8000." }] };
    expect(await codeOf(extract(TEXT, "en", data, TODAY, fakeModel(twice, twice).callModel))).toBe("ai_invalid_output");
  });

  it("a name with a full stop in it, a quotation and a number do not make a second sentence", async () => {
    const reasons = [
      "George Tănase apare în IONUT RUSU vs. GEORGE TANASE și cere 8000 pe proiect.",
      "Managerul a spus: „Costi Max cere acum 8000 pe proiect.”",
      "Costi Max cere acum 8.000 de euro pe proiect",
    ];
    for (const reason of reasons) {
      const model = fakeModel({ changes: [{ ...fee, reason }] });
      expect(await extract(TEXT, "ro", data, TODAY, model.callModel)).toHaveLength(1);
      expect(model.sent).toHaveLength(1);
    }
  });
});

describe("Extract: a change keeps the rules of the Dataset", () => {
  it("a Talent made External without the Division of the externals is dropped; an episode without its hosts too", async () => {
    const changes = [
      { kind: "edit_talent", reason: "Costi Max este acum extern.", talentId: "tal_costi_max", field: "isExternal", value: true },
      { kind: "add_project", reason: "Un episod nou.", title: "Episod nou", type: "episode", parentId: "prj_a_fost_o_gluma", status: "proposed", startDate: "2027-03-01", talents: [{ talentId: "tal_george_tanase", role: "guest" }] },
      fee,
    ];
    const model = fakeModel({ changes });
    const drafts = await extract(TEXT, "ro", data, TODAY, model.callModel);
    expect(drafts.map((d) => d.after)).toEqual([{ fee: 8000 }]);
    expect(model.sent).toHaveLength(1);
  });

  it("a value the Store cannot hold goes back to the model", async () => {
    const tooBig = { changes: [{ ...fee, value: 2_147_483_648 }] };
    expect(await codeOf(extract(TEXT, "ro", data, TODAY, fakeModel(tooBig, tooBig).callModel))).toBe("ai_invalid_output");
  });
});

describe("Extract: Active Data that changes while the model writes", () => {
  const changes = [
    fee,
    { kind: "edit_talent", reason: "Drăcea cere 3000 pe proiect.", talentId: "tal_dracea", field: "fee", value: 3000 },
    { kind: "add_unavailability", reason: "Costi Max lipsește în ianuarie.", talentId: "tal_costi_max", startDate: "2027-01-01", endDate: "2027-01-31", note: null },
  ];
  const withoutCostiMax = { ...data, talents: data.talents.filter((t) => t.id !== "tal_costi_max"), projectTalents: data.projectTalents.filter((l) => l.talentId !== "tal_costi_max") };
  /** A Store that answers with each of these in turn, as the endpoint reads it before and after the model. */
  const storeOf = (...states: { data: typeof data; dataVersion: number }[]) => () => Promise.resolve(states.shift()!);

  it("a Talent removed meanwhile: the changes about that Talent are dropped, the others stay", async () => {
    const read = storeOf({ data, dataVersion: 1 }, { data: withoutCostiMax, dataVersion: 2 });
    const drafts = await extractFromStore(TEXT, "ro", read, TODAY, fakeModel({ changes }).callModel);
    expect(drafts.map((d) => [d.action, d.entity, d.recordId])).toEqual([["edit", "talent", "tal_dracea"]]);
  });

  it("a value changed meanwhile: before and summary are written from Active Data as it is now", async () => {
    const raised = { ...data, talents: data.talents.map((t) => (t.id === "tal_costi_max" ? { ...t, fee: 2200 } : t)) };
    const read = storeOf({ data, dataVersion: 1 }, { data: raised, dataVersion: 2 });
    const [draft] = await extractFromStore(TEXT, "en", read, TODAY, fakeModel({ changes: [fee] }).callModel);
    expect(draft).toMatchObject({ before: { fee: 2200 }, after: { fee: 8000 }, summary: "Changes Costi Max: Fee: €2,200 → €8,000.", reason: TEXT, origin: "ai" });
  });

  it("nothing changed meanwhile: the Proposals are the ones the model's answer gave", async () => {
    const read = storeOf({ data, dataVersion: 1 }, { data, dataVersion: 1 });
    expect(await extractFromStore(TEXT, "ro", read, TODAY, fakeModel({ changes }).callModel)).toHaveLength(3);
  });
});
