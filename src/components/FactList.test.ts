import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { buildMeta } from "../app/api/meta/meta";
import { testData } from "../engine/testData";
import { makeNames } from "../i18n/sentences";
import { translate } from "../i18n/translate";
import { FactList } from "./FactList";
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
