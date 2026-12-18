// Agent A: ce face parserul din client (src/components/followUp.ts) cu continuări libere,
// pe un ecran real (grupuri de 3, al doilea card selectat). Fără model, date din data/seed.
import { loadDataset } from "../../../src/server/db/seedFiles";
import { answerQuery } from "../../../src/app/api/opportunities/answer";
import { followUp } from "../../../src/components/followUp";
import { fillQueryDefaults } from "../../../src/shared/query";
import type { Meta } from "../../../src/shared/api";

const data = loadDataset("data/seed");
const res = answerQuery(fillQueryDefaults({ resultType: "groups", groupSize: 3, genreIds: ["gen_comedy"] }), { data, dataVersion: 1 }, "2026-12-18");
if (!res.ok) throw new Error(res.message);
const shown = res.value;
const selected = shown.opportunities[1];
console.log("ecran:", shown.opportunities.slice(0, 3).map((o) => o.members.map((m) => m.name + (m.isExternal ? "(ext)" : "")).join(" + ")));
const meta = { skills: data.skills } as unknown as Meta;
const phrases = [
  "al doilea", "îmi place a doua variantă", "o iau pe a doua", "mă duc pe varianta 2", "the second one",
  "compară primul cu al doilea", "compară-i pe primii doi", "care e diferența între 1 și 2?",
  "păstrează-l pe al doilea și găsește-i doi parteneri", "înlocuiește-l doar pe cel extern",
  "schimbă-l pe al treilea", "schimbă-l pe " + selected.members[2].name, "schimbă genul în pop",
  "schimbă perioada în martie", "păstrează doar interni", "păstrează-i pe primii doi și schimbă-l pe al treilea",
  "înlocuiește-l pe " + selected.members[0].name + " cu cineva care cântă", "altcineva în locul lui " + selected.members[0].name,
  "fă-mi o idee cu ei", "o idee pentru grupul ăsta", "propune un videoclip cu cei trei", "de ce sunt ăștia trei împreună?",
  "keep the second and replace the third",
];
for (const p of phrases) {
  const withSel = followUp(p, shown, selected, meta);
  const noSel = followUp(p, shown, null, meta);
  const fmt = (f: ReturnType<typeof followUp>) => f === null ? "-> server" : f.kind + ("id" in f ? `(${f.id})` : "index" in f ? `(${f.index})` : "indices" in f ? `(${f.indices})` : "");
  console.log(JSON.stringify(p), "| cu selecție:", fmt(withSel), "| fără selecție:", fmt(noSel));
}
