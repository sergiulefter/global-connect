import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import type { Translate } from "@/app/providers";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults } from "@/shared/query";
import { describeQuery } from "./describe";
import { makeNames } from "./sentences";
import { translate } from "./translate";

const meta = buildMeta({ data: loadDataset("data/seed"), dataVersion: 8, pendingProposalCount: 0 });

function run(input: Parameters<typeof fillQueryDefaults>[0], lang: "ro" | "en") {
  const names = makeNames(meta, lang);
  const t: Translate = (key, params) => translate(lang, key, params);
  return describeQuery(fillQueryDefaults(input), names, meta, t);
}

describe("describeQuery", () => {
  it("describes a Talent Anchor search with projectType and collaboration", () => {
    const ro = run({ anchorType: "talent", anchorId: "tal_inna", projectType: "song", collaboration: "never_worked" }, "ro");
    expect(ro.text).toBe("Persoane pentru INNA, pentru o piesă, cu care nu a mai lucrat");
    expect([...ro.covered]).toEqual(expect.arrayContaining(["anchor", "resultType", "projectType", "collaboration"]));

    const en = run({ anchorType: "talent", anchorId: "tal_inna", projectType: "song", collaboration: "never_worked" }, "en");
    expect(en.text).toBe("People for INNA, for a song, who have not worked together");
  });

  it("describes two-person relationship projectFacts", () => {
    const ro = run({
      intent: "facts",
      resultType: "projects",
      projectFacts: { kind: "relationship", talentId: "tal_smiley", withTalentId: "tal_alex_velea" },
    }, "ro");
    expect(ro.text).toBe("Ce au făcut împreună Smiley și Alex Velea");
    expect(ro.covered.has("intent")).toBe(true);

    const en = run({
      intent: "facts",
      resultType: "projects",
      projectFacts: { kind: "relationship", talentId: "tal_smiley", withTalentId: "tal_alex_velea" },
    }, "en");
    expect(en.text).toBe("What Smiley and Alex Velea did together");
  });

  it("describes a single-person songs projectFacts query", () => {
    const ro = run({
      intent: "facts",
      resultType: "projects",
      projectFacts: { kind: "songs", talentId: "tal_delia" },
    }, "ro");
    expect(ro.text).toBe("Piese cu Delia");

    const en = run({
      intent: "facts",
      resultType: "projects",
      projectFacts: { kind: "songs", talentId: "tal_delia" },
    }, "en");
    expect(en.text).toBe("Songs with Delia");
  });

  it("describes a factual list with repeated appearances", () => {
    const ro = run({
      intent: "facts",
      condition: { history: { projectId: "prj_testul_poligraf", roles: ["guest"], min: 2 } },
    }, "ro");
    expect(ro.text).toBe("Invitat la TESTUL POLIGRAF (Detectorul de Minciuni) de cel puțin 2 ori");
    expect(ro.covered.has("condition")).toBe(true);

    const en = run({
      intent: "facts",
      condition: { history: { projectId: "prj_testul_poligraf", roles: ["guest"], min: 2 } },
    }, "en");
    expect(en.text).toBe("Guest on TESTUL POLIGRAF (Detectorul de Minciuni) at least 2 times");
  });

  it("describes groups of 3 with projectType, genre and platform", () => {
    const ro = run({
      resultType: "groups",
      groupSize: 3,
      projectType: "video_series",
      genreIds: ["gen_comedy"],
      platforms: ["youtube"],
    }, "ro");
    expect(ro.text).toBe("Echipe de 3, pentru o serie video, gen comedie, pe YouTube");

    const en = run({
      resultType: "groups",
      groupSize: 3,
      projectType: "video_series",
      genreIds: ["gen_comedy"],
      platforms: ["youtube"],
    }, "en");
    expect(en.text).toBe("Groups of 3, for a video series, comedy, on YouTube");
  });

  it("describes a fixed idea and Projects for a Talent", () => {
    const idea = run({
      anchorType: "talent",
      anchorId: "tal_delia",
      additionalTalentIds: ["tal_the_motans"],
      resultType: "ideas",
    }, "ro");
    expect(idea.text).toBe("Idee cu Delia și The Motans");

    const projects = run({
      anchorType: "talent",
      anchorId: "tal_delia",
      resultType: "projects",
    }, "en");
    expect(projects.text).toBe("Projects for Delia");
  });

  it("caps qualifiers so extra filters stay available as chips", () => {
    const res = run({
      anchorType: "talent",
      anchorId: "tal_inna",
      projectType: "song",
      roles: ["featured"],
      genreIds: ["gen_pop"],
      platforms: ["youtube"],
      collaboration: "never_worked",
      includeExternal: false,
    }, "ro");
    expect(res.covered.has("projectType")).toBe(true);
    expect(res.covered.has("includeExternal")).toBe(false);
  });
});
