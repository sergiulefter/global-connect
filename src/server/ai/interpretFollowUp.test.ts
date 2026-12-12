import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { defaultQuery } from "../../shared/api";
import { fillQueryDefaults } from "../../shared/query";
import { readSeedFiles } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { currentSearchFields, interpret } from "./interpret";
import { AiError } from "./modelClient";

// ai.md, Interpret: a name the data does not have, and refining the search
// on screen. The model is a list of answers; the real model is tried by hand.

const TODAY = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const BRAND = fillQueryDefaults({ anchorType: "brand", anchorId: "brd_brizzo_fizz", platforms: ["instagram"] });

const ask = (question: string, answers: object[], current?: typeof BRAND) => {
  const model = fakeModel(...answers);
  return { answer: interpret(question, data, TODAY, model.callModel, undefined, current), sent: model.sent };
};

describe("Interpret: a question that starts from a name the data does not have", () => {
  it("a known name stands in through a Segment Anchor: stand_in, and people for it", async () => {
    const { answer } = ask("Pe cine îmi recomanzi pentru o campanie eMAG?", [
      { anchorType: "segment", anchorId: "seg_mainstream_national_family", unknownNames: ["eMAG"], unknownStart: "eMAG" },
    ]);
    const { query, warnings } = await answer;
    expect(query).toMatchObject({ anchorType: "segment", anchorId: "seg_mainstream_national_family", resultType: "people" });
    expect(warnings).toEqual([{ code: "stand_in", params: { name: "eMAG" } }]);
  });

  it("a name the model does not know gives unknown_start and no Anchor; other names stay unknown_name", async () => {
    const { answer } = ask("Cine merge la o campanie Solara Fest, fără Sam Nobody?", [
      { unknownNames: ["Solara Fest", "Sam Nobody"], unknownStart: "Solara Fest" },
    ]);
    const { query, warnings } = await answer;
    expect(query.anchorType).toBeNull();
    expect(warnings).toEqual([
      { code: "unknown_start", params: { name: "Solara Fest" } },
      { code: "unknown_name", params: { name: "Sam Nobody" } },
    ]);
  });

  it("an unknownStart that is not in unknownNames, or with a Brand Anchor, goes back to the model", async () => {
    const wrong = { unknownNames: [], unknownStart: "Solara Fest" };
    await expect(ask("campanie Solara Fest", [wrong, wrong]).answer).rejects.toBeInstanceOf(AiError);
    const asBrand = { anchorType: "brand", anchorId: "brd_brizzo_fizz", unknownNames: ["Solara Fest"], unknownStart: "Solara Fest" };
    const { answer, sent } = ask("campanie Solara Fest", [asBrand, { unknownNames: ["Solara Fest"], unknownStart: "Solara Fest" }]);
    expect((await answer).warnings[0].code).toBe("unknown_start");
    expect(sent[1].user).toContain("Audience Segment");
  });
});

describe("Interpret: refining the search on screen", () => {
  it("the model reads the current search as the fields that differ from their defaults", async () => {
    expect(currentSearchFields(BRAND)).toEqual({ anchorType: "brand", anchorId: "brd_brizzo_fizz", platforms: ["instagram"] });
    expect(currentSearchFields(defaultQuery())).toEqual({});
    const { answer, sent } = ask("fără externi", [{ mode: "refine", includeExternal: false, unknownNames: [] }], BRAND);
    await answer;
    expect(sent[0].user).toBe(`Current search: ${JSON.stringify(currentSearchFields(BRAND))}\nQuestion: fără externi`);
  });

  it("refine keeps every field the model did not write; a list written replaces the list", async () => {
    const { answer } = ask("doar pe TikTok, fără externi", [{ mode: "refine", platforms: ["tiktok"], includeExternal: false, unknownNames: [] }], BRAND);
    expect((await answer).query).toEqual({ ...BRAND, platforms: ["tiktok"], includeExternal: false });
  });

  it("a refine with another Anchor brings back the defaults of Result Type and goal (rule 9)", async () => {
    const current = fillQueryDefaults({ anchorType: "brand", anchorId: "brd_brizzo_fizz", goal: "new_audience", includeExternal: false });
    const changes = { mode: "refine", anchorType: "talent", anchorId: "tal_inna", unknownNames: [] };
    const { query } = await ask("și pentru INNA", [changes], current).answer;
    expect(query).toMatchObject({ anchorType: "talent", anchorId: "tal_inna", goal: "balanced", resultType: "people", includeExternal: false });
  });

  it("new ignores the current search", async () => {
    const step = { anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } as const;
    const { query } = await ask("Cine ar fi potrivit ca invitat la Testul Poligraf?", [{ mode: "new", ...step, unknownNames: [] }], BRAND).answer;
    expect(query).toEqual(fillQueryDefaults({ ...step, roles: [...step.roles] }));
  });

  it("with a current search, an answer without mode goes back to the model", async () => {
    const { answer, sent } = ask("fără externi", [{ includeExternal: false, unknownNames: [] }, { mode: "refine", includeExternal: false, unknownNames: [] }], BRAND);
    expect((await answer).query.platforms).toEqual(["instagram"]);
    expect(sent[1].user).toContain("write mode new or refine");
  });
});
