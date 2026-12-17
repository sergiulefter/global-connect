import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { buildMeta } from "../app/api/meta/meta";
import { testData } from "../engine/testData";
import { makeNames } from "../i18n/sentences";
import { translate } from "../i18n/translate";
import { runEngine } from "../engine/engine";
import { loadDataset } from "../server/db/seedFiles";
import { factsSchema } from "../shared/opportunity";
import { fillQueryDefaults } from "../shared/query";
import { Evidence, FactList } from "./FactList";
import type { Labels } from "./condition-labels";

it.each(["ro", "en"] as const)("gives every factual Talent the same unranked Details action in %s", (lang) => {
  const data = testData({
    talents: Array.from({ length: 11 }, (_, i) => ({ id: `tal_${i}`, genres: ["gen_pop"], reach: 100 })),
  });
  const meta = buildMeta({ data, dataVersion: 1, pendingProposalCount: 0 });
  const t: Labels["t"] = (key, params) => translate(lang, key, params);
  const rows = data.talents.map(({ id }) => ({ talentId: id, credits: [], skillIds: [], audienceSegmentIds: [] }));
  const html = renderToStaticMarkup(createElement(FactList, { rows, meta, names: makeNames(meta, lang), t }));
  for (const { id } of data.talents.slice(0, 10)) {
    expect(html).toContain(`aria-label="${t("ask.aboutAnchor", { name: id })}"`);
  }
  expect(html).not.toContain("tal_10");
  expect(html).toContain(t("history.page", { page: 1, total: 2 }));
  expect(html).not.toContain(t("card.rank", { n: 1 }));
  expect(html).not.toContain(t("card.whyFirst"));
  expect(html).not.toContain("bg-meter-fill");
});

it.each(["ro", "en"] as const)("shows both roles, sources and the newest duet first in %s", (lang) => {
  const data = loadDataset("data/seed");
  const meta = buildMeta({ data, dataVersion: 6, pendingProposalCount: 0 });
  const names = makeNames(meta, lang);
  const t: Labels["t"] = (key, params) => translate(lang, key, params);
  const query = fillQueryDefaults({ intent: "facts", condition: { history: {
    withTalentId: "tal_the_motans", types: ["music_video"], roles: ["lead", "featured"], withRoles: ["featured", "lead"],
  } } });
  const fact = factsSchema.parse(runEngine(query, data, "2026-12-17").facts).find((f) => f.talentId === "tal_delia")!;
  expect(fact.credits.map((c) => [c.projectId, c.role, c.collaborators])).toEqual([
    ["prj_delia_ramai", "lead", [{ talentId: "tal_the_motans", role: "featured" }]],
    ["prj_the_motans_weekend", "featured", [{ talentId: "tal_the_motans", role: "lead" }]],
  ]);
  const html = renderToStaticMarkup(createElement(Evidence, { fact, names, t }));
  expect(html.indexOf("Rămâi")).toBeLessThan(html.indexOf("Weekend"));
  expect(html).toContain(t("history.direct"));
  expect(html).toContain('href="https://www.youtube.com/watch?v=Le9jRdfPVBA"');
  expect(html).toContain(names.enumLabel("role", "featured"));
  expect(html).toContain(t("history.source", { host: "youtube.com" }));
  const compact = renderToStaticMarkup(createElement(Evidence, { fact, names, t, compact: true }));
  expect(compact).toContain("Rămâi");
  expect(compact).not.toContain("href=");
});

it("never describes a shared lineup as direct or exposes source notes as links", () => {
  const data = loadDataset("data/seed");
  const meta = buildMeta({ data, dataVersion: 6, pendingProposalCount: 0 });
  const names = makeNames(meta, "en");
  const t: Labels["t"] = (key, params) => translate("en", key, params);
  const query = fillQueryDefaults({ intent: "facts", condition: { history: { projectId: "prj_nibiru", link: "lineup" } } });
  for (const p of data.projects) p.source = "javascript:alert(1); https://user:pw@example.com; editorial notes; https://example.com/item";
  const [fact] = factsSchema.parse(runEngine(query, data, "2026-12-17").facts);
  expect(fact.credits[0].sources).toEqual(["https://example.com/item"]);
  const html = renderToStaticMarkup(createElement(Evidence, { fact, names, t }));
  expect(html).toContain(t("history.lineup"));
  expect(html).not.toContain(t("history.direct"));
});

it.each(["ro", "en"] as const)("labels archival credits without implying co-appearance in %s", (lang) => {
  const data = loadDataset("data/seed");
  const names = makeNames(buildMeta({ data, dataVersion: 7, pendingProposalCount: 0 }), lang);
  const t: Labels["t"] = (key, params) => translate(lang, key, params);
  for (const [projectId, key] of [
    ["prj_poligraf_best_of_prieteni", "history.compilation"], ["prj_intre_showuri", "history.seriesGuest"],
  ] as const) {
    const query = fillQueryDefaults({ intent: "facts", condition: { history: { projectId, scope: "self", roles: ["guest"] } } });
    const [fact] = factsSchema.parse(runEngine(query, data, "2026-12-17").facts);
    const html = renderToStaticMarkup(createElement(Evidence, { fact, names, t }));
    expect(html).toContain(t(key));
    expect(html).not.toContain(t("history.direct"));
    expect(html).not.toContain(names.enumLabel("projectType", "episode"));
  }
});
