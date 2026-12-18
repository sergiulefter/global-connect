// Agent C: ce face vocabularul de revizii (src/shared/pitchConstraints.ts) cu cereri tastate. Fără model.
import { mergeConstraints, directions } from "../../../src/shared/pitchConstraints";
import { revisionContext } from "../../../src/server/ai/pitchConstraints";
import { asksForAnother } from "../../../src/server/ai/pitchQuality";

const requests = [
  "Altă idee", "Mai îndrăzneț", "Într-un format existent",
  "mai amuzant", "fă-o mai amuzantă", "pe TikTok, 30 de secunde", "fără cântat", "fara cantat", "să nu cânte", "fără muzică",
  "mai scurt", "pentru un public mai tânăr", "pentru adolescenți", "fără public", "cu publicul din sală",
  "fără YouTube", "pe Instagram în loc de TikTok", "de pe TikTok pe Instagram", "un singur cadru, fără voice-over",
  "jumătate de minut", "un minut", "maxim 45 de secunde", "45 de secunde in loc de 30 de secunde",
  "nu vreau altă idee, doar mai scurt", "o altă idee, dar tot pe TikTok", "vreau ceva fără dialog", "fără dialoguri lungi",
  "mai puțin cântat", "fără vot", "nu pe YouTube ci pe TikTok", "in format reels", "pe Spotify", "pe Netflix",
  "mai serios", "mai emoționant", "Make it funnier", "on TikTok, 30 seconds", "no singing",
];
for (const r of requests) {
  const merged = mergeConstraints([], r);
  console.log(`„${r}” -> ${merged === null ? "null (conflict, UI blochează)" : JSON.stringify(merged)}${asksForAnother(r) ? "  [asksForAnother]" : ""}`);
}
console.log("\nLanț: pe TikTok, 30 de secunde -> mai scurt");
const a = mergeConstraints([], "pe TikTok, 30 de secunde")!;
console.log(JSON.stringify(a), "->", JSON.stringify(mergeConstraints(a, "mai scurt")));
console.log("Lanț: pe TikTok, 30 de secunde -> fără cântat -> pentru un public mai tânăr");
const b = mergeConstraints(mergeConstraints(a, "fără cântat")!, "pentru un public mai tânăr")!;
console.log(JSON.stringify(b));
console.log("instrucțiuni:", JSON.stringify(revisionContext(b, ["YouTube"])));
console.log("\ndirections pe proză generată:", JSON.stringify(directions("Publicul votează finalul, iar Delia cântă fără dialog.")));
