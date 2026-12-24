import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import type { Translate } from "@/app/providers";
import { runEngine } from "@/engine/engine";
import { makeNames } from "@/i18n/sentences";
import { translate } from "@/i18n/translate";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults, type ProjectFactRequest } from "@/shared/query";
import { ProjectFactList } from "./ProjectFactList";

const data = loadDataset("data/seed");
const meta = buildMeta({ data, dataVersion: 9, pendingProposalCount: 0 });

it.each(["ro", "en"] as const)("shows pair answers alongside dated, separately counted evidence in %s", lang => {
  const names = makeNames(meta, lang);
  const t: Translate = (key, params) => translate(lang, key, params);
  const render = (request: ProjectFactRequest) => {
    const query = fillQueryDefaults({ intent: "facts", projectFacts: request });
    const result = runEngine(query, data, "2026-12-21").projectFacts!;
    return renderToStaticMarkup(createElement(ProjectFactList, { request, result, names, t }));
  };
  const songs = { kind: "songs" as const, talentId: "tal_the_motans", withTalentId: "tal_delia" };
  const both = render(songs);
  expect(both).toContain(t("credits.pair.reciprocal"));
  expect(both).toContain("2019-04-01");
  expect(both).toContain("2017-03-11");
  expect(both).toContain("href=\"https://");
  const early = render({ ...songs, to: "2017-12-31" });
  expect(early).toContain("The Motans feat. Delia");
  expect(early).not.toContain("Rămâi");
  expect(render({ ...songs, to: "2016-12-31" })).toContain(t("credits.pair.unclear"));

  const pair = { talentId: "tal_petre_stefan", withTalentId: "tal_albert_nbn" };
  const mixed = render({ kind: "relationship", ...pair });
  expect(mixed).toContain(t("credits.pair.both"));
  const [direct, lineups] = mixed.split(t("credits.lineups", { n: 3 }));
  expect(direct).toContain(t("credits.direct", { n: 2 }));
  expect(direct).toContain("Penthouse");
  expect(direct).toContain("ROCKSTAR");
  expect(lineups).toContain("NIBIRU");
  expect(lineups).not.toContain("ROCKSTAR");
  const recent = render({ kind: "projects", ...pair, from: "2026-01-01" });
  expect(recent).toContain(t("credits.pair.lineupsOnly"));
  expect(recent).not.toContain(t("credits.pair.both"));
});

it.each(["ro", "en"] as const)("shows both roles and evidence gaps for a named subject in %s", lang => {
  const names = makeNames(meta, lang);
  const t: Translate = (key, params) => translate(lang, key, params);
  const render = (projectId: string) => {
    const request = { kind: "recording" as const, projectId, talentId: "tal_irina_rimes" };
    const query = fillQueryDefaults({ intent: "facts", projectFacts: request });
    const result = runEngine(query, data, "2026-12-24").projectFacts!;
    return renderToStaticMarkup(createElement(ProjectFactList, { request, result, names, t }));
  };
  const name = "Irina Rimes";
  const mixed = render("prj_the_motans_nota_de_plata");
  expect(mixed).toContain(t("recording.both", { name }));
  expect(mixed).toContain(t("recording.noVocal"));
  expect(mixed).toContain(names.list(["The Motans", "INNA"]));
  expect(mixed).toContain("2017-09-26");
  expect(mixed).toContain("https://www.youtube.com/watch?v=BCA-O0eJQzE");
  const lyrics = render("prj_bastien_drama");
  expect(lyrics).toContain(t("recording.lyricist", { name }));
  expect(lyrics).toContain(t("recording.unknown"));
  expect(lyrics).not.toContain(t("recording.both", { name }));
  expect(render("prj_irina_killa_bandana")).toContain(t("recording.author", { name }));
  const vocal = render("prj_irina_carlas_3_inimi");
  expect(vocal).toContain(t("recording.vocal", { name }));
  expect(vocal).toContain(t("recording.unknownWriter", { name }));
});
