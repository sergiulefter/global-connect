// Agent F: verifică afirmații din docs față de cod, fără model și fără Store.
import { individualCasting } from "../../../src/server/ai/interpretConditions";
import { fillQueryDefaults } from "../../../src/shared/query";

const rank = { projectType: "brand_campaign" } as never;
const qs = [
  "Am nevoie de cineva pentru o campanie de vară",
  "Caut pe cineva pentru o campanie de vară",
  "Cine ar merge la o campanie de vară?",
  "Recomandă-mi pe cineva pentru campanie",
  "Who would fit a summer campaign?",
  "Someone for a summer campaign",
];
for (const q of qs) console.log(JSON.stringify(q), "individualCasting =>", individualCasting(q, rank));
console.log("default resultType fără Anchor:", fillQueryDefaults({ anchorType: null }).resultType);
