import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "@/engine/testData";
import { readSeedFiles } from "@/server/db/seedFiles";
import type { ActiveData } from "@/shared/activeData";
import { projectPageSchema } from "@/shared/pages";
import { buildProjectPage } from "./projectPage";

// GET /api/projects/{id} on the real Dataset (docs/01-architecture/api.md;
// docs/02-ui/screens/pages.md, Project Page).

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const page = (id: string, from: ActiveData = data) => buildProjectPage(id, from)!;
/** The Source line of a Talent, as the Dataset has it. */
const stampOf = (talentId: string) => {
  const { source, updatedAt } = data.talents.find((t) => t.id === talentId)!;
  return { source, updatedAt };
};

describe("Project page", () => {
  it("every Project of the Dataset gives a page of the agreed shape, with its own fields unchanged", () => {
    for (const project of data.projects) {
      const built = page(project.id);
      expect(projectPageSchema.parse(built)).toEqual(built);
      expect(built).toMatchObject(project);
    }
  });

  it("an id that is not a Project gives no page", () => {
    expect(buildProjectPage("prj_nothing", data)).toBeNull();
    expect(buildProjectPage("tal_selly", data)).toBeNull();
  });

  it("a series lists its episodes newest first, each with its dates and source", () => {
    const series = page("prj_a_fost_o_gluma");
    expect(series.parent).toBeNull();
    expect(series.brand).toBeNull();
    expect(series.children.map((c) => [c.id, c.startDate])).toEqual([
      ["prj_afg_ep68_alex_velea", "2026-12-03"],
      ["prj_afg_ep63_the_mic", "2024-10-21"],
      ["prj_afg_ep62", "2024-06-20"],
      ["prj_afg_ep61_editie_speciala", "2024-05-12"],
      ["prj_afg_ep60", "2024-04-04"],
      ["prj_afg_ep59", "2024-03-10"],
      ["prj_afg_ep58_schimbari_mari", "2023-09-21"],
      ["prj_afg_ep54_america_express", "2022-05-26"],
      ["prj_afg_ep03", "2019-05-21"],
      ["prj_afg_ep01", "2019-04-25"],
    ]);
    expect(series.children[0]).toMatchObject({ type: "episode", status: "finished", endDate: null, updatedAt: "2026-12-01T00:00:00Z" });
    expect(series.children[0].source).toMatch(/^https:/);
    expect(Object.keys(series.children[0])).toEqual(["id", "title", "type", "startDate", "endDate", "status", "source", "updatedAt"]);
  });

  it("the people come in the order of the Role list, then by name", () => {
    expect(page("prj_a_fost_o_gluma").talents).toEqual([
      { id: "tal_catalin_bordea", name: "Cătălin Bordea", role: "host", isExternal: false, ...stampOf("tal_catalin_bordea") },
      { id: "tal_micutzu", name: "Micutzu", role: "host", isExternal: false, ...stampOf("tal_micutzu") },
    ]);
    expect(page("prj_buzz_house_1").talents.map((t) => `${t.name} ${t.role}`)).toEqual([
      "Cezara Cristescu lead", "Costi Max lead", "Drăcea lead", "Erika Isac lead", "Selly lead",
      "Adrian Elicopter featured", "Iorga featured", "Tania Popa featured", "BRomania producer",
    ]);
    expect(page("prj_poligraf_smiley_velea_connectr").talents.map((t) => [t.name, t.role, t.isExternal])).toEqual([
      ["Selly", "host", false], ["Alex Velea", "guest", false], ["Connect-R", "guest", true], ["Smiley", "guest", true],
    ]);
  });

  it("each of the people carries the Source line of the Talent, not of the Project", () => {
    const series = page("prj_a_fost_o_gluma");
    expect(series.talents[0].source).toMatch(/^https:/);
    expect(series.talents[0].source).not.toBe(series.source);
    // A Talent that an approved Proposal made External: the badge comes with where that was learned.
    const edited: ActiveData = {
      ...data,
      talents: data.talents.map((t) => (t.id === "tal_micutzu" ? { ...t, isExternal: true, source: "Call with the manager", updatedAt: "2026-12-12T09:00:00Z" } : t)),
    };
    expect(page("prj_a_fost_o_gluma", edited).talents[1]).toEqual({
      id: "tal_micutzu", name: "Micutzu", role: "host", isExternal: true, source: "Call with the manager", updatedAt: "2026-12-12T09:00:00Z",
    });
    expect(page("prj_a_fost_o_gluma", edited).source).toBe(series.source);
  });

  it("an episode names its parent; a campaign names its Brand", () => {
    const episode = page("prj_afg_ep68_alex_velea");
    expect(episode.parent).toEqual({ id: "prj_a_fost_o_gluma", title: "A fost o Glumă cu Bordea și Micutzu" });
    expect(episode.children).toEqual([]);
    const withBrand = testData({
      talents: [{ id: "tal_a" }],
      brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
      projects: [{ id: "prj_camp_brizzo_fizz", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_a", "featured"]] }],
    });
    expect(page("prj_camp_brizzo_fizz", withBrand).brand).toEqual({ id: "brd_brizzo_fizz", name: "brd_brizzo_fizz" });
  });

  it("Open Roles, Platforms and the linked lists have a fixed order", () => {
    const series = page("prj_a_fost_o_gluma");
    expect(series.openRoles).toEqual([{ role: "guest", count: 2 }]);
    expect(series.platforms).toEqual(["youtube", "tiktok", "instagram", "live"]);
    expect(series.genres.map((g) => g.nameRo)).toEqual(["Comedie", "Podcast / Interviu"]);
    expect(series.requiredSkills.map((s) => s.nameRo)).toEqual(["Improvizație", "Prezență scenică", "Scriere de comedie", "Storytelling"]);
    expect(series.audienceSegments.map((s) => s.nameRo)).toEqual([
      "Adulți urbani interviuri și cinema", "Gen Z urban alternativ și indie", "Tineri adulți urbani podcast și lifestyle",
    ]);
    // The comedian row comes first in the input; the Role list has guest before comedian and lead before featured.
    const orderedRoles = testData({
      talents: [{ id: "tal_a" }],
      projects: [
        { id: "prj_comedy", type: "video_series", status: "proposed", openRoles: [["comedian", 2], ["guest", 2]] },
        { id: "prj_video", type: "music_video", status: "proposed", openRoles: [["featured", 1], ["lead", 1]] },
      ],
    });
    expect(page("prj_comedy", orderedRoles).openRoles).toEqual([{ role: "guest", count: 2 }, { role: "comedian", count: 2 }]);
    expect(page("prj_video", orderedRoles).openRoles).toEqual([{ role: "lead", count: 1 }, { role: "featured", count: 1 }]);
  });
});
