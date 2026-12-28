import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildMeta } from "@/app/api/meta/meta";
import { answerQuery } from "@/app/api/opportunities/answer";
import type { Translate } from "@/app/providers";
import { opportunityName } from "@/i18n/cardText";
import { makeNames } from "@/i18n/sentences";
import { translate } from "@/i18n/translate";
import { loadDataset } from "@/server/db/seedFiles";
import { fillQueryDefaults } from "@/shared/query";
import { Comparison, ComparisonStrip } from "./Comparison";

const store = { data: loadDataset("data/seed"), dataVersion: 11, pendingProposalCount: 0 };
const meta = buildMeta(store);

describe.each(["ro", "en"] as const)("Comparison in %s", (lang) => {
  const names = makeNames(meta, lang);
  const t: Translate = (key, params) => translate(lang, key, params);

  it.each(["people", "groups", "projects"] as const)("shows only the first %s result until another is selected from the list", (resultType) => {
    const anchor = resultType === "projects"
      ? { anchorType: "talent" as const, anchorId: "tal_selly" }
      : { anchorType: "project" as const, anchorId: "prj_testul_poligraf" };
    const result = answerQuery(fillQueryDefaults({ ...anchor, resultType }), store, "2026-12-28");
    if (!result.ok) throw new Error(result.message);
    const list = result.value.opportunities;
    expect(list.length).toBeGreaterThan(3);
    const first = list[1], second = list.at(-1)!;
    const render = (cards: typeof list, compact = false) => renderToStaticMarkup(createElement(Comparison, {
      cards, compact, names, t, close() {},
    }));
    const name = (o: typeof first) => renderToStaticMarkup(createElement("span", null, opportunityName(o, names)))
      .slice("<span>".length, -"</span>".length);
    expect(render([])).not.toContain('role="dialog"');
    const preview = render([first]);
    expect(preview).toContain(t("chat.compareCount", { n: 1 }));
    expect(preview).toContain(t("chat.comparing"));
    expect(preview).toContain(name(first));
    expect(preview).not.toContain(t("card.comparisonTitle"));
    expect(preview).toContain('role="region"');
    expect(preview).not.toContain('role="dialog"');
    expect(preview).not.toContain('aria-modal="true"');
    expect(preview.match(/<h3/g)).toHaveLength(1);
    expect(preview.match(/<button/g)).toHaveLength(1);
    expect(render([first], true)).not.toContain('role="region"');
    const strip = renderToStaticMarkup(createElement(ComparisonStrip, { first, names, t, close() {} }));
    expect(strip).toContain(name(first));
    expect(strip).toContain(t("chat.comparing"));
    expect(strip.match(/<button/g)).toHaveLength(1);

    const compared = render([first, second]);
    expect(compared).toContain('aria-modal="true"');
    expect(render([first, second], true)).toContain('role="dialog"');
    expect(compared).toContain(t("chat.compareCount", { n: 2 }));
    expect(compared).not.toContain(t("chat.comparing"));
    expect(compared).toContain(name(first));
    expect(compared).toContain(name(second));
    expect(compared.indexOf(name(first))).toBeLessThan(compared.indexOf(name(second)));
    expect(compared).toContain(t("reason.connection.label"));
    expect(compared).toContain(t("card.comparisonTitle"));
  });
});
