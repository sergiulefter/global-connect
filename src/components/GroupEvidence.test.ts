import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { buildMeta } from "../app/api/meta/meta";
import { makeNames } from "../i18n/sentences";
import { translate } from "../i18n/translate";
import { loadDataset } from "../server/db/seedFiles";
import { fillQueryDefaults, querySchema } from "../shared/query";
import type { Labels } from "./condition-labels";
import { chipsFor, resetField } from "./query-chips";
import { GroupEvidence } from "./GroupEvidence";
import { GroupConditionEditor } from "./GroupConditionEditor";

const meta = buildMeta({ data: loadDataset("data/seed"), dataVersion: 6, pendingProposalCount: 0 });
const query = fillQueryDefaults({ anchorType: "project", anchorId: "prj_testul_poligraf", resultType: "groups",
  roles: ["guest"], groupConditions: [
    { operator: "at_least", count: 1, condition: { field: "skillIds", value: "skl_improvisation" } },
    { operator: "at_most", count: 0, condition: { history: { types: ["film"] } } },
  ] });

it.each(["ro", "en"] as const)("labels confirmed, absent and unknown members and the manual controls in %s", (lang) => {
  const names = makeNames(meta, lang);
  const t: Labels["t"] = (key, params) => translate(lang, key, params);
  const labels = { t, names, meta };
  const rules = query.groupConditions;
  const html = renderToStaticMarkup(createElement(GroupEvidence, { rules, labels,
    evidence: [{ talentIds: ["tal_delia"], unknownIds: ["tal_mira"] }, { talentIds: [], unknownIds: [] }] }));
  expect(html).toContain("Delia");
  expect(html).toContain(t("groupRules.unknown", { names: "MIRA" }));
  expect(html).toContain(t("groupRules.none"));
  expect(html).toContain(names.skill("skl_improvisation"));
  const editor = renderToStaticMarkup(createElement(GroupConditionEditor, { rules, labels, size: 2, change() {} }));
  expect(editor).toContain(t("groupRules.exactly"));
  expect(editor).toContain(t("groupRules.addHistory"));
  const chip = chipsFor(query, meta, names, t).find((c) => c.field === "groupConditions");
  expect(chip?.value).toContain(t("groupRules.at_least"));
  expect(chip?.value).toContain(t("groupRules.at_most"));
  expect(resetField(query, "groupConditions")).toEqual({ ...query, groupConditions: [] });
});

it("clears counted conditions when leaving a group or changing the Anchor", () => {
  for (const key of ["resultType", "anchor"] as const) {
    const reset = querySchema.parse(resetField(query, key));
    expect(reset.groupConditions).toEqual([]);
  }
});
