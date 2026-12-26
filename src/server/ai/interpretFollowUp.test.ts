import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "../../engine/testData";
import type { ActiveData } from "../../shared/activeData";
import { defaultQuery } from "../../shared/api";
import { fillQueryDefaults } from "../../shared/query";
import { readSeedFiles } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { currentSearchFields, interpret } from "./interpret";

// ai.md, Interpret: a name the data does not have, and refining the search
// on screen. The model is a list of answers; the real model is tried by hand.

const TODAY = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const BRAND = fillQueryDefaults({ anchorType: "brand", anchorId: "brd_brizzo_fizz", platforms: ["instagram"] });
const brandData = testData({
  talents: [{ id: "tal_inna", platforms: ["instagram", "tiktok"] }],
  brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
  projects: [
    { id: "prj_camp", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_inna", "featured"]] },
    { id: "prj_testul_poligraf", type: "video_series", status: "active", openRoles: [["guest", 2]], talents: [["tal_inna", "host"]] },
  ],
});
brandData.talents[0].name = "INNA";
brandData.brands[0].name = "Brizzo Fizz";
brandData.projects[1].title = "Testul Poligraf";

const ask = (question: string, answers: object[], current?: typeof BRAND, active: ActiveData = data) => {
  const model = fakeModel(...answers);
  return { answer: interpret(question, active, TODAY, model.callModel, undefined, current), sent: model.sent };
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
    const { answer } = ask("Cine merge la o campanie Solara Fest pe TikTok, fără Sam Nobody?", [
      { platforms: ["tiktok"], unknownNames: ["Solara Fest", "Sam Nobody"], unknownStart: "Solara Fest" },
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
    expect((await ask("campanie Solara Fest", [wrong, wrong]).answer).warnings[0].params).toEqual({ reason: "clarify" });
    const asBrand = { anchorType: "brand", anchorId: "brd_brizzo_fizz", unknownNames: ["Solara Fest"], unknownStart: "Solara Fest" };
    const { answer, sent } = ask("campanie Solara Fest", [asBrand, { unknownNames: ["Solara Fest"], unknownStart: "Solara Fest" }], undefined, brandData);
    expect((await answer).warnings[0].code).toBe("unknown_start");
    expect(sent[1].user).toContain("Audience Segment");
  });
});

describe("Interpret: refining the search on screen", () => {
  it("the model reads the current search as the fields that differ from their defaults", async () => {
    expect(currentSearchFields(BRAND)).toEqual({ anchorType: "brand", anchorId: "brd_brizzo_fizz", platforms: ["instagram"] });
    expect(currentSearchFields(defaultQuery())).toEqual({});
    const { answer, sent } = ask("limitează lista la talente interne", [{ mode: "refine", includeExternal: false, unknownNames: [] }], BRAND, brandData);
    await answer;
    expect(sent[0].user).toBe(`Current search: ${JSON.stringify(currentSearchFields(BRAND))}\nQuestion: limitează lista la talente interne`);
  });

  it("refine keeps every field the model did not write; a list written replaces the list", async () => {
    const { answer } = ask("doar pe TikTok, fără externi", [{ mode: "refine", platforms: ["tiktok"], includeExternal: false, unknownNames: [] }], BRAND, brandData);
    expect((await answer).query).toEqual({ ...BRAND, platforms: ["tiktok"], includeExternal: false });
  });

  it("a refine with another Anchor brings back the defaults of Result Type and goal (rule 9)", async () => {
    const current = fillQueryDefaults({ anchorType: "brand", anchorId: "brd_brizzo_fizz", goal: "new_audience", includeExternal: false });
    const changes = { mode: "refine", anchorType: "talent", anchorId: "tal_inna", unknownNames: [] };
    const { query } = await ask("și pentru INNA", [changes], current, brandData).answer;
    expect(query).toMatchObject({ anchorType: "talent", anchorId: "tal_inna", goal: "balanced", resultType: "people", includeExternal: false });
  });

  it("new ignores the current search", async () => {
    const step = { anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } as const;
    const { query } = await ask("Cine ar fi potrivit ca invitat la Testul Poligraf?", [{ mode: "new", ...step, unknownNames: [] }], BRAND, brandData).answer;
    expect(query).toEqual(fillQueryDefaults({ ...step, roles: [...step.roles] }));
  });

  it("with a current search, an answer without mode goes back to the model", async () => {
    const { answer, sent } = ask("limitează lista la talente interne", [{ includeExternal: false, unknownNames: [] }, { mode: "refine", includeExternal: false, unknownNames: [] }], BRAND, brandData);
    expect((await answer).query.platforms).toEqual(["instagram"]);
    expect(sent[1].user).toContain("write mode new or refine");
  });
});

describe("Interpret: connection preferences", () => {
  const anchor = { anchorType: "talent", anchorId: "tal_delia" } as const;
  const current = fillQueryDefaults({ ...anchor, goal: "new_audience", collaboration: "never_worked", connectionPreference: "proven" });

  it.each([
    ["Prefer colaborări noi", "discovery"],
    ["Prefer chimie demonstrată", "proven"],
    ["Acum prefer chimie demonstrată", "proven"],
    ["Now, I prefer new collaborators", "discovery"],
    ["Use balanced connections", "balanced"],
    ["Revino la modul automat", "auto"],
  ])("changes only the preference for %s", async (text, connectionPreference) => {
    const { answer, sent } = ask(text, [], current);
    expect((await answer).query).toEqual({ ...current, connectionPreference });
    expect(sent).toHaveLength(0);
  });

  it.each([
    ["Pe cine recomanzi pentru Delia? Prefer colaborări noi.", "discovery"],
    ["Prefer chimia demonstrată, pe cine recomanzi pentru Delia?", "proven"],
    ["Who would fit Delia? I prefer proven chemistry", "proven"],
    ["Who would fit Delia preferably new collaborators", "discovery"],
  ] as const)("keeps a soft preference out of the model's eligibility decision for %s", async (text, connectionPreference) => {
    const { answer, sent } = ask(text, [anchor]);
    expect((await answer).query).toEqual(fillQueryDefaults({ ...anchor, connectionPreference }));
    expect(sent[0].user).toMatch(/^(?:pe cine recomanzi pentru|who would fit) Delia$/i);
  });

  it("understands proven chemistry in a group brief", async () => {
    const { answer, sent } = ask("Propune un duo cu Delia cu chimie demonstrată", []);
    expect((await answer).query).toMatchObject({ connectionPreference: "proven", collaboration: "any", resultType: "groups" });
    expect(sent).toHaveLength(0);
  });

  it.each(["Who fits Delia? Only previous collaborators", "Who fits Delia? I don't prefer new collaborators",
    "Who fits Delia? Previous collaborators", "Only a duo with proven chemistry"])(
    "leaves constraints and negations intact for %s", async (text) => {
      const { answer, sent } = ask(text, [anchor]);
      expect((await answer).query.connectionPreference).toBe("auto");
      expect(sent[0].user).toBe(text);
    },
  );

  it("preserves explicit constraints in the same question", async () => {
    const { answer, sent } = ask("Only previous collaborators for Delia, prefer discovery", [{ ...anchor, collaboration: "worked_before" }]);
    expect((await answer).query).toMatchObject({ connectionPreference: "discovery", collaboration: "worked_before" });
    expect(sent[0].user).toBe("Only previous collaborators for Delia");
  });

  it("keeps an unrelated refinement and resets for new and factual searches", async () => {
    const refined = await ask("fără externi", [{ mode: "refine", includeExternal: false }], current).answer;
    expect(refined.query).toEqual({ ...current, includeExternal: false });
    const fresh = await ask("Who fits INNA?", [{ mode: "new", anchorType: "talent", anchorId: "tal_inna" }], current).answer;
    expect(fresh.query.connectionPreference).toBe("auto");
    const facts = await ask("Show only facts", [{ mode: "refine", intent: "facts" }], current).answer;
    expect(facts.query).toMatchObject({ intent: "facts", connectionPreference: "auto" });
  });

  it("does not confuse audience goals with connection preferences", async () => {
    const { answer, sent } = ask("Who fits Delia? Prefer a balanced audience", [{ ...anchor, goal: "balanced" }]);
    expect((await answer).query.connectionPreference).toBe("auto");
    expect(sent[0].user).toContain("balanced audience");
  });
});
