import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Translate } from "@/app/providers";
import { translate } from "../i18n/translate";
import { mergeConstraints } from "../shared/pitchConstraints";
import { PitchRequests } from "./PitchRequests";

it.each(["ro", "en"] as const)("labels removable requirements in %s, including exclusions and notes", (lang) => {
  const t: Translate = (key, params) => translate(lang, key, params);
  const constraints = mergeConstraints([{ kind: "note", text: "Library" }], "At most 30 seconds on TikTok without voiceover. One take.")!;
  const html = renderToStaticMarkup(createElement(PitchRequests, { constraints, t, newIdea: true, disabled: false, onRevise() {} }));
  for (const name of ["TikTok", t("pitchConstraints.oneTake"), "Library", t("pitchConstraints.max", { time: "30 s" }),
    t("pitchConstraints.without", { name: t("pitchConstraints.voiceover").toLowerCase() })]) {
    expect(html).toContain(t("pitchConstraints.remove", { name }));
  }
  expect(html).toContain(t("pitchConstraints.clear"));
  expect(html).toContain(t("pitchConstraints.clearLabel"));
  expect(html).toContain(t("pitchConstraints.custom"));
  expect(html).not.toContain(t("card.pitchExisting"));
});

it("keeps landing controls inert without presenting live revision instructions", () => {
  const t: Translate = (key, params) => translate("en", key, params);
  const html = renderToStaticMarkup(createElement(PitchRequests, { t, constraints: [], newIdea: false, disabled: false }));
  expect(html).toContain("inert");
  expect(html).not.toContain(t("pitchConstraints.automatic"));
});
