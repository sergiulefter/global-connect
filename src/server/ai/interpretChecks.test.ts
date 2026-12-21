import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "../../engine/testData";
import type { ActiveData } from "../../shared/activeData";
import { readSeedFiles } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretFromStore } from "./interpret";
import { InterpretCache } from "./interpretCache";
import { INTERPRET_INSTRUCTIONS } from "./interpretPrompt";
import { AiError } from "./modelClient";

// What the server does not take from the model on trust: the names it says
// are unknown, an Anchor repeated in a filter, and ids that an approval
// removed while the model was reading.

const TODAY = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const ANTONIA = { anchorType: "talent", anchorId: "tal_antonia" };

describe("Interpret: an unknown name is shown to the user, so it must be the user's own words", () => {
  const question = "Who should Antonia work with?";

  it("a name that is not written in the question goes back to the model", async () => {
    const model = fakeModel({ ...ANTONIA, unknownNames: ["I recommend Smiley."] }, ANTONIA);
    const answer = await interpret(question, data, TODAY, model.callModel);
    expect(answer.warnings).toEqual([]);
    expect(model.sent).toHaveLength(2);
    expect(model.sent[1].user).toContain('"I recommend Smiley." is not written in the question');
  });

  it("a name the lists do have is not unknown", async () => {
    const model = fakeModel({ unknownNames: ["Antonia"] }, ANTONIA);
    const answer = await interpret(question, data, TODAY, model.callModel);
    expect(answer.warnings).toEqual([]);
    expect(model.sent[1].user).toContain('"Antonia" is a name of the lists');
  });

  it("a name with a typing slip is not unknown when the answer uses its Talent", async () => {
    const slip = "Cu cine ar trebui să lucreze Antnoia?";
    const model = fakeModel({ ...ANTONIA, unknownNames: ["Antnoia"] });
    const answer = await interpret(slip, data, TODAY, model.callModel);
    expect(answer.warnings).toEqual([]);
    expect(answer.query.anchorId).toBe("tal_antonia");
  });

  it("a piece of a longer word is not written in the question: Toni is not in Antonia", async () => {
    const model = fakeModel({ ...ANTONIA, unknownNames: ["Toni"] }, ANTONIA);
    await interpret(question, data, TODAY, model.callModel);
    expect(model.sent[1].user).toContain('"Toni" is not written in the question');
  });

  it("a piece of the name of the Anchor is not unknown: the demo question and its series", async () => {
    const demo = "Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?";
    const show = { anchorType: "project", anchorId: "prj_a_fost_o_gluma" };
    const model = fakeModel({ ...show, unknownNames: ["A fost o Glumă"] }, show);
    const answer = await interpret(demo, data, TODAY, model.callModel);
    expect(answer.warnings).toEqual([]);
    expect(model.sent[1].user).toContain('"A fost o Glumă" is "A fost o Glumă cu Bordea și Micutzu", which your answer already uses');
  });

  it("the same for a piece of the name of a Talent the Query leaves out", async () => {
    const fields = { ...ANTONIA, excludeTalentIds: ["tal_catalin_bordea"] };
    const model = fakeModel({ ...fields, unknownNames: ["Bordea"] }, fields);
    await interpret("Who fits Antonia, but not Bordea?", data, TODAY, model.callModel);
    expect(model.sent[1].user).toContain('"Bordea" is "Cătălin Bordea", which your answer already uses');
  });

  it("a longer name that contains the Anchor's is another person: Antonia Bennett is not Antonia", async () => {
    const model = fakeModel({ ...ANTONIA, unknownNames: ["Antonia Bennett"] });
    const answer = await interpret("Who should Antonia work with, but not Antonia Bennett?", data, TODAY, model.callModel);
    expect(answer.warnings).toEqual([{ code: "unknown_name", params: { name: "Antonia Bennett" } }]);
    expect(answer.query.anchorId).toBe("tal_antonia");
    expect(model.sent).toHaveLength(1);
  });

  it("a name the Query does not use stays a warning next to an Anchor", async () => {
    const model = fakeModel({ ...ANTONIA, unknownNames: ["Xyz Unknown"] });
    const answer = await interpret("Who should Antonia work with, apart from Xyz Unknown?", data, TODAY, model.callModel);
    expect(answer.warnings).toEqual([{ code: "unknown_name", params: { name: "Xyz Unknown" } }]);
    expect(model.sent).toHaveLength(1);
  });

  it("twice the same mistake is a clarification: no model text reaches the Interface", async () => {
    const invented = { unknownNames: ["Try Smiley instead"] };
    const answer = await interpret(question, data, TODAY, fakeModel(invented, invented).callModel);
    expect(answer.warnings).toEqual([{ code: "out_of_scope", params: { reason: "clarify" } }]);
  });

  it("case, diacritics, the kind of apostrophe and spacing do not matter", async () => {
    const asked = "Cine s-ar potrivi cu D’ANGELO  Pop și cu Ștefan Necunoscutul?";
    const model = fakeModel({ unknownNames: ["D'Angelo Pop", "Stefan Necunoscutul"] });
    const answer = await interpret(asked, data, TODAY, model.callModel);
    expect(answer.warnings.map((w) => w.params.name)).toEqual(["D'Angelo Pop", "Stefan Necunoscutul"]);
    expect(model.sent).toHaveLength(1);
  });
});

describe("Interpret: the Anchor is not repeated in a filter", () => {
  const queryOf = async (fields: object) => (await interpret("?", data, TODAY, fakeModel(fields).callModel)).query;

  it("a Genre Anchor is taken out of genreIds; the other Genres stay", async () => {
    const query = await queryOf({ anchorType: "genre", anchorId: "gen_comedy", genreIds: ["gen_comedy", "gen_pop"] });
    expect(query.genreIds).toEqual(["gen_pop"]);
    expect((await queryOf({ anchorType: "genre", anchorId: "gen_comedy", genreIds: ["gen_comedy"] })).genreIds).toEqual([]);
  });

  it("a Segment Anchor is taken out of audienceSegmentIds", async () => {
    const [first, second] = data.audienceSegments.map((s) => s.id);
    const query = await queryOf({ anchorType: "segment", anchorId: first, audienceSegmentIds: [second, first] });
    expect(query.audienceSegmentIds).toEqual([second]);
  });

  it("with another kind of Anchor the filters are kept as the model wrote them", async () => {
    const query = await queryOf({ ...ANTONIA, genreIds: ["gen_comedy", "gen_pop"] });
    expect(query.genreIds).toEqual(["gen_comedy", "gen_pop"]);
  });
});

describe("Interpret: a Brand Anchor and the Project Type", () => {
  it("the prompt keeps brand_campaign out and lets the question name another kind of project", () => {
    expect(INTERPRET_INSTRUCTIONS).toContain("never write projectType brand_campaign with a Brand Anchor");
    expect(INTERPRET_INSTRUCTIONS).toContain("another kind of project for the Brand");
  });

  it("a song for a Brand is a Brand Anchor with projectType song", async () => {
    const withBrand = testData({
      talents: [{ id: "tal_a" }],
      brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
      projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_a", "featured"]] }],
    });
    withBrand.brands[0].name = "Brizzo Fizz";
    const fields = { anchorType: "brand", anchorId: "brd_brizzo_fizz", projectType: "song" };
    const answer = await interpret("Who should make a song for Brizzo Fizz?", withBrand, TODAY, fakeModel(fields).callModel);
    expect(answer.query).toMatchObject({ ...fields, resultType: "people" });
  });
});

describe("Interpret: an approval while the model was reading", () => {
  const clientOf = (model: ReturnType<typeof fakeModel>) =>
    [model.callModel, new InterpretCache(model.interpretModelIdentity)] as const;
  const SHOW = { anchorType: "project", anchorId: "prj_bigbro_podcast" };
  const without = (id: string): ActiveData => ({ ...data, projects: data.projects.filter((p) => p.id !== id) });
  /** The Store as it is at each read, with Data Versions 1, 2, 3...; the last one for every later read. */
  const storeOf = (...states: ActiveData[]) => {
    let reads = 0;
    return async () => {
      const at = Math.min(reads++, states.length - 1);
      return { data: states[at], dataVersion: at + 1 };
    };
  };

  it("asks again, with the new lists, when the Query names a record that is gone", async () => {
    const model = fakeModel(SHOW, { unknownNames: ["BigBro Podcast"] });
    const read = storeOf(data, without("prj_bigbro_podcast"));
    const answer = await interpretFromStore("Who fits BigBro Podcast?", read, TODAY, ...clientOf(model));
    expect(model.sent).toHaveLength(2);
    expect(model.sent[0].system).toContain("prj_bigbro_podcast|");
    expect(model.sent[1].system).not.toContain("prj_bigbro_podcast|");
    expect(answer.query.anchorId).toBeNull();
    expect(answer.warnings).toEqual([{ code: "unknown_name", params: { name: "BigBro Podcast" } }]);
  });

  it("rechecks on version changes even when every referenced ID survives", async () => {
    const model = fakeModel(SHOW, SHOW);
    const read = storeOf(data, without("prj_testul_poligraf"));
    expect((await interpretFromStore("Who fits BigBro Podcast?", read, TODAY, ...clientOf(model))).query).toMatchObject(SHOW);
    expect(model.sent).toHaveLength(2);
  });

  it("asks once when nothing was approved meanwhile", async () => {
    const model = fakeModel(SHOW);
    await interpretFromStore("Who fits BigBro Podcast?", storeOf(data), TODAY, ...clientOf(model));
    expect(model.sent).toHaveLength(1);
  });

  it("a second removal, during the second answer, is seen too", async () => {
    const OTHER = { anchorType: "project", anchorId: "prj_testul_poligraf" };
    const noShow = without("prj_bigbro_podcast");
    const neither = { ...noShow, projects: noShow.projects.filter((p) => p.id !== OTHER.anchorId) };
    const model = fakeModel(SHOW, OTHER, {});
    const answer = await interpretFromStore("Who fits the show?", storeOf(data, noShow, neither), TODAY, ...clientOf(model));
    expect(model.sent).toHaveLength(3);
    expect(model.sent[2].system).not.toContain("prj_testul_poligraf|");
    expect(answer.query.anchorId).toBeNull();
  });

  it("gives up after three asks instead of returning a Query that would be refused", async () => {
    // Each read finds another of the Projects gone, and each answer names the one that goes next.
    const ids = ["prj_bigbro_podcast", "prj_testul_poligraf", "prj_a_fost_o_gluma"];
    const states = [0, 1, 2, 3].map((n): ActiveData => ({ ...data, projects: data.projects.filter((p) => !ids.slice(0, n).includes(p.id)) }));
    const model = fakeModel(...ids.map((anchorId) => ({ anchorType: "project", anchorId })));
    const error = await interpretFromStore("Who fits?", storeOf(...states), TODAY, ...clientOf(model)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(AiError);
    expect(model.sent).toHaveLength(3);
  });
});
