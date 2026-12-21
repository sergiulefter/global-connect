import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "../../engine/testData";
import * as e from "../../shared/enums";
import { readSeedFiles } from "../db/seedFiles";
import { extractSystemMessage } from "./extractPrompt";
import { INTERPRET_INSTRUCTIONS, interpretSystemMessage } from "./interpretPrompt";

// What docs/01-architecture/ai.md says every prompt must contain, and the
// order that lets the model server reuse what it has already read.

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const system = interpretSystemMessage(data, "2026-12-13");

describe("the Interpret prompt: what it contains", () => {
  it("the job in one sentence and 'answer with one JSON object only'", () => {
    expect(system.startsWith("You turn one question")).toBe(true);
    expect(system).toContain("Answer with one JSON object only");
  });

  it("every output field and every allowed value", () => {
    const fields = [
      ...["anchorType", "anchorId", "resultType", "groupSize", "simultaneous", "positions", "groupConditions", "at_least", "at_most", "exactly", "periodStart", "periodEnd", "goal", "collaboration"],
      ...["differentDivisions", "includeExternal", "talentTypes", "divisionIds", "genreIds", "audienceSegmentIds"],
      ...["skillIds", "roles", "platforms", "energyLevels", "communicationStyles", "projectType", "budget"],
      ...["additionalTalentIds", "excludeTalentIds", "excludeGenreIds", "limit", "unknownNames", "notApplied", "projectFacts"],
    ];
    for (const field of fields) expect(INTERPRET_INSTRUCTIONS).toContain(field);
    const lists = [e.talentTypeSchema, e.projectTypeSchema, e.roleSchema, e.platformSchema, e.energyLevelSchema, e.communicationStyleSchema];
    for (const list of lists) expect(INTERPRET_INSTRUCTIONS).toContain(list.options.join(", "));
  });

  it("the instruction to use only ids from the lists", () => {
    expect(INTERPRET_INSTRUCTIONS).toContain("Use only ids from the lists below, copied exactly");
  });

  it("two solved examples, one Romanian and one English, with ids that are not in the Dataset", () => {
    expect(INTERPRET_INSTRUCTIONS).toContain("Question: Cine ar fi potrivit ca invitat");
    expect(INTERPRET_INSTRUCTIONS).toContain("Question: Find three people");
    const ids = new Set([...data.talents, ...data.projects].map((r) => r.id));
    expect(["prj_example_show", "tal_example_person"].filter((id) => ids.has(id))).toEqual([]);
  });

  it("groups for a Project Anchor only when several people are asked for together", () => {
    expect(INTERPRET_INSTRUCTIONS).toContain('With a Project as the Anchor, write resultType groups when the question asks for several people together for it: "doi invitați", "o pereche de invitați", "a duo", "two guests who know each other"');
    expect(INTERPRET_INSTRUCTIONS).toContain('such as "who should be on the next episode", is not a question about groups: write no resultType');
    expect(INTERPRET_INSTRUCTIONS).toContain("two or a pair is groupSize 2, three or a trio is groupSize 3");
  });

  it("every Talent, Project and Brand, and every Division, Genre, Audience Segment and Skill", () => {
    for (const t of data.talents) expect(system).toContain(`${t.id} | ${t.name}`);
    const sections = system.split("\n\n").filter((part) => part.startsWith("Projects of type "));
    for (const p of data.projects) {
      const rows = sections.find((part) => part.startsWith(`Projects of type ${p.type} (`))?.split("\n");
      expect(rows).toContain(`${p.id}|${p.title}`);
    }
    const original = data.projects.map((p) => `${p.id} | ${p.title} | ${p.type}`).join("\n");
    expect(sections.join("\n\n").length).toBeLessThan(original.length);
    for (const b of data.brands) expect(system).toContain(`${b.id} | ${b.name}`);
    for (const d of data.divisions) expect(system).toContain(`${d.id} | ${d.name}`);
    for (const row of [...data.genres, ...data.audienceSegments, ...data.skills]) {
      expect(system).toContain(`${row.id} | ${row.nameRo} | ${row.nameEn}`);
    }
  });

  it("today's date and the period table, ready to copy", () => {
    expect(system).toContain("# Today\n2026-12-13");
    expect(system).toContain("next month | 2027-01-01 | 2027-01-31");
    expect(system).toContain("next 2 months | 2026-12-13 | 2027-02-13");
    expect(system).toContain("February | 2027-02-01 | 2027-02-28 | 2026-02-01 | 2026-02-28");
    expect(system).toContain("December | 2026-12-01 | 2026-12-31 | 2026-12-01 | 2026-12-31");
  });

  it("every reason the model may give for a refusal", () => {
    for (const reason of ["price", "plan", "popularity", "chat", "campaign_brief", "selection", "idea_request"]) {
      expect(INTERPRET_INSTRUCTIONS).toContain(`"${reason}"`);
    }
  });

  it("omits the Brands list when Active Data has no Brands, and includes it when Brands exist", () => {
    expect(data.brands).toHaveLength(0);
    expect(system).not.toContain("Brands (id | name):");
    expect(extractSystemMessage(data, "2026-12-13")).not.toContain("Brands (id | name):");
    const withBrand = testData({
      talents: [{ id: "tal_a" }],
      brands: [{ id: "brd_a", categoryId: "cat_a" }],
      projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_a", talents: [["tal_a", "featured"]] }],
    });
    withBrand.brands[0].name = "Acme";
    const promptWithBrand = interpretSystemMessage(withBrand, "2026-12-13");
    expect(promptWithBrand).toContain("Brands (id | name):\nbrd_a | Acme");
    expect(extractSystemMessage(withBrand, "2026-12-13")).toContain("Brands (id | name):\nbrd_a | Acme");
  });

  it("only ids, names and Project types go to the model: no Fee, no bio", () => {
    const withFee = testData({ talents: [{ id: "tal_a", fee: 2500 }] });
    withFee.talents[0].bio = "Unique private biography";
    const prompt = interpretSystemMessage(withFee, "2026-12-13");
    expect(prompt).not.toContain("Unique private biography");
    expect(prompt).not.toContain("2500");
    expect(system).not.toMatch(/\bfee\b/i);
  });
});

describe("the Interpret prompt: the order", () => {
  it("what never changes comes first, then the lists, then the date and the period table", () => {
    expect(system.startsWith(INTERPRET_INSTRUCTIONS)).toBe(true);
    const at = (text: string) => system.indexOf(text);
    expect(at("# Lists")).toBeGreaterThan(INTERPRET_INSTRUCTIONS.length - 1);
    expect(at("# Today")).toBeGreaterThan(at("Skills (id |"));
    expect(at("# Period table")).toBeGreaterThan(at("# Today"));
  });

  it("the instructions are the same text for any data and any day", () => {
    const few = { ...data, talents: data.talents.slice(0, 3) };
    expect(interpretSystemMessage(few, "2027-03-01").startsWith(INTERPRET_INSTRUCTIONS)).toBe(true);
  });

  it("another day changes only the end of the message", () => {
    const tomorrow = interpretSystemMessage(data, "2026-12-14");
    const shared = system.slice(0, system.indexOf("# Today"));
    expect(tomorrow.startsWith(shared)).toBe(true);
    expect(tomorrow).not.toBe(system);
  });
});

it("distinguishes opponents from shared episodes", () => {
  expect(INTERPRET_INSTRUCTIONS).toContain('Who faced Example Person on Example Show?\nAnswer: {"outOfScope":"pair_history"}');
});

it("keeps music video production separate from direction and audio production", () => {
  expect(INTERPRET_INSTRUCTIONS).toContain('Cine a produs videoclipul pentru Piesa Exemplu?\nAnswer: {"outOfScope":"missing_credits"}');
});

it("keeps singer and internal filters with the telecom experience Skill", () => {
  expect(INTERPRET_INSTRUCTIONS).toContain('"talentTypes":["singer"],"includeExternal":false,"skillIds":["skl_example_telecom"]');
});
