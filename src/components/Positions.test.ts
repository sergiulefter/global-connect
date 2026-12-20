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
import { PositionEditor, PositionEvidence, PositionShortage } from "./Positions";

const meta = buildMeta({ data: loadDataset("data/seed"), dataVersion: 6, pendingProposalCount: 0 });
const query = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_inna", resultType: "groups", groupSize: 3,
  positions: [{ field: "skillIds", value: "skl_live_singing" },
    { and: [{ field: "platforms", value: "tiktok" }, { history: { projectId: "prj_nibiru", min: 3 } }] }] });

it.each(["ro", "en"] as const)("shows who fills each position, limits additions and explains the blocked position in %s", (lang) => {
  const names = makeNames(meta, lang);
  const t: Labels["t"] = (key, params) => translate(lang, key, params);
  const labels = { t, names, meta };
  const editor = renderToStaticMarkup(createElement(PositionEditor, { query, labels, change() {} }));
  expect(editor).toContain(t("positions.label", { n: 2 }));
  expect(editor).not.toContain(t("positions.add"));
  const blank = renderToStaticMarkup(createElement(PositionEditor, { query: { ...query, positions: [] }, labels, change() {} }));
  expect(blank).toContain(t("positions.addHistory"));
  const evidence = renderToStaticMarkup(createElement(PositionEvidence, {
    positions: query.positions, labels, ids: ["tal_mira", "tal_delia"],
  }));
  expect(evidence.indexOf("MIRA")).toBeGreaterThan(0);
  expect(evidence.indexOf("Delia")).toBeGreaterThan(evidence.indexOf("MIRA"));
  expect(evidence).toContain(names.skill("skl_live_singing"));
  expect(evidence).toContain("NIBIRU");
  expect(evidence).toContain(lang === "ro" ? "cel puțin 3" : "at least 3");
  const shortage = renderToStaticMarkup(createElement(PositionShortage, { labels, query, edit() {},
    issue: { counts: [35, 0], blocked: [1], reason: "empty", suggestion: { position: 1, criterion: 0 } } }));
  expect(shortage).toContain(t("positions.empty"));
  expect(shortage).toContain(t("positions.count", { count: 0 }));
  expect(shortage).toContain(t("positions.relax", { n: 2, criterion: t("filters.platforms") + ": TikTok" }));
  const chip = chipsFor(query, meta, names, t).find((c) => c.field === "positions");
  expect(chip?.value).toBe("2");
  expect(resetField(query, "positions")).toEqual({ ...query, positions: [] });
});

it("clears position requirements on a mode or Anchor change", () => {
  for (const key of ["resultType", "anchor"] as const) {
    expect(querySchema.parse(resetField(query, key)).positions).toEqual([]);
  }
});

it("points to a group rule when positions can be assigned but the group is incompatible", () => {
  const names = makeNames(meta, "en");
  const t: Labels["t"] = (key, params) => translate("en", key, params);
  const html = renderToStaticMarkup(createElement(PositionShortage, { labels: { names, t, meta },
    query: { ...query, differentDivisions: true }, edit() {},
    issue: { counts: [5, 2], blocked: [], reason: "combination" } }));
  expect(html).toContain(t("positions.relaxGroup", { criterion: t("filters.differentDivisions") }));
});
