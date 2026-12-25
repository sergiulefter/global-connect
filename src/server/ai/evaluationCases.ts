import controls from "../../engine/catalogue.cases.json";
import type { Recording } from "../../shared/opportunity";
import type { Language, Meta } from "../../shared/api";
import { fillQueryDefaults, parseQuery, type Query } from "../../shared/query";

type Prompt = {
  text: string;
  previousQuestion?: string;
};
export type EvaluationCase = Prompt & { id: string; language: Language } & Expectation;
type Expectation = (
  | { kind: "facts"; query: Query; expected: string[] }
  | { kind: "projects"; query: Query; direct: string[]; lineups: string[]; recording?: Recording }
  | { kind: "groups"; query: Query }
  | { kind: "pause"; reason: string }
  | { kind: "revision"; forbidden: RegExp; required: RegExp[]; previous: string }
);

const englishTail = [
  "Who appears in NIBIRU programmes?",
  "Who in GTU is on TikTok and has no recorded NIBIRU programme appearances?",
  "Who in trap has documented live rap sets?",
  "Who in trap has the live singing skill?",
  "Who has both campaign experience and beauty content skills?",
  "Who in our group is on TikTok and has been on an adventure reality show?",
  "Who in our group is on TikTok and has appeared in films?",
  "Which Global Records singers have at least three completed music credits?",
  "Which singers in our group have public experience with telecom campaigns?",
  "Which creators have gaming and streaming experience?",
];

function english(i: number, query: Query, meta: Meta) {
  const tailStart = controls.length - englishTail.length;
  if (i >= tailStart) return englishTail[i - tailStart];
  if (query.skillIds.length) {
    const name = meta.skills.find((s) => s.id === query.skillIds[0])!.nameEn;
    return query.includeExternal ? `Who has the profile skill “${name}”?` : `Who in our internal roster has the skill “${name}”?`;
  }
  if (query.audienceSegmentIds.length) {
    const name = meta.audienceSegments.find((s) => s.id === query.audienceSegmentIds[0])!.nameEn;
    return `Who is associated with the audience segment “${name}”?`;
  }
  if (query.condition && "history" in query.condition) {
    const { brandId, withTalentId } = query.condition.history;
    if (brandId) return `Who appears in the demo campaigns for ${meta.brands.find((b) => b.id === brandId)!.name}?`;
    if (withTalentId) return `Who shares credits with ${meta.talents.find((t) => t.id === withTalentId)!.name} on completed songs or music videos?`;
  }
  throw Error(`Missing translation for control ${controls[i].number}`);
}

const vocal = { roles: ["lead", "featured"], withRoles: ["lead", "featured"], types: ["music_video"], withTalentId: "tal_mira" };
const facts = (history: unknown) => {
  const input = parseQuery({ intent: "facts", condition: { history } });
  if (!input.success) throw Error(input.issues.join(", "));
  return input.query;
};
const mira = ["Cu cine a cântat MIRA în videoclipuri?", "Who did MIRA sing with in music videos?"];
const previous = [
  "Delia cântă prima strofă într-un duet de 30 de secunde. The Motans răspunde pe TikTok, fără public sau vot.",
  "Delia sings the first verse in a 30-second duet. The Motans answers on TikTok with no audience or vote.",
];

// The 17 editorial scenarios. Unsupported requests should pause rather than
// silently discard a requirement. A refusal is not counted as feature support.
function scenarios(n: number) {
  const pause = (ro: string, en: string, reason: string, follows?: string[]) =>
    ({ kind: "pause" as const, text: [ro, en][n], reason, previousQuestion: follows?.[n] });
  const casting = ["Caut doi invitați noi pentru Testul Poligraf. Unul să improvizeze bine.",
    "Find two new Testul Poligraf guests. At least one must be good at improvisation."];
  return [
    { kind: "facts", text: mira[n], query: facts(vocal), expected: ["tal_bvcovia", "tal_mario_fresh", "tal_rares"] },
    { kind: "facts", text: ["Dintre ei, cu cine a lansat după 2023?", "Among them, who released music after 2023?"][n],
      previousQuestion: mira[n], query: facts({ ...vocal, from: "2024-01-01" }), expected: ["tal_rares"] },
    { kind: "projects", text: ["Cine a fost invitatul cui între Delia și The Motans?",
      "Between Delia and The Motans, who featured on whose release?"][n],
      query: fillQueryDefaults({ intent: "facts", projectFacts: {
        talentId: "tal_delia", withTalentId: "tal_the_motans", kind: "songs",
      } }),
      direct: ["prj_delia_ramai", "prj_the_motans_weekend"], lineups: [] },
    { kind: "facts", text: ["Cine a regizat Rămâi și cine a produs piesa?", "Who directed Rămâi and who produced the song?"][n],
      query: facts({ projectId: "prj_delia_ramai", roles: ["director", "producer"] }), expected: ["tal_bogdan_paun", "tal_sickotoy"] },
    { kind: "projects", text: ["A cântat Irina Rimes pe Nota de plată sau a scris la piesă?",
      "Did Irina Rimes sing on Nota de plată or write it?"][n],
      query: fillQueryDefaults({ intent: "facts", projectFacts: { kind: "recording",
        talentId: "tal_irina_rimes", projectId: "prj_the_motans_nota_de_plata" } }),
      direct: [], lineups: [], recording: {
        projectId: "prj_the_motans_nota_de_plata", startDate: "2017-09-26",
        sources: ["https://www.youtube.com/watch?v=BCA-O0eJQzE"], performers: ["tal_the_motans", "tal_inna"],
        music: ["Irina Rimes"], lyrics: ["Irina Rimes"], writing: [],
      } },
    { kind: "projects", text: ["Petre Ștefan și Albert NBN au doar apariții la festivaluri împreună?",
      "Have Petre Ștefan and Albert NBN only shared festival lineups?"][n],
      query: fillQueryDefaults({ intent: "facts", projectFacts: {
        talentId: "tal_petre_stefan", withTalentId: "tal_albert_nbn", kind: "relationship",
      } }),
      direct: ["prj_petre_stefan_penthouse", "prj_petre_stefan_rockstar"],
      lineups: ["prj_nibiru_beraria_2026_09_01", "prj_nibiru_arena_2026_08_13", "prj_beach_please_2025"] },
    pause("Cine nu a făcut campanie pentru NIBIRU?", "Who has never worked on a NIBIRU campaign?", "campaign coverage"),
    { kind: "groups", text: casting[n], query: fillQueryDefaults({
      anchorType: "project", anchorId: "prj_testul_poligraf", resultType: "groups", roles: ["guest"],
      groupConditions: [{ operator: "at_least", count: 1, condition: { field: "skillIds", value: "skl_improvisation" } }],
    }) },
    pause("Păstrează primul invitat, schimbă doar al doilea și evită comedia de stand-up.",
      "Keep the first guest, replace only the second and avoid stand-up comedy.", "selected members", casting),
    { kind: "groups", text: ["Vreau un duet de 30 de secunde pentru The Motans și Delia. Fără public, fără vot.",
      "Give me a 30-second duet for The Motans and Delia. No audience, no voting."][n],
      query: fillQueryDefaults({ anchorType: "talent", anchorId: "tal_the_motans", additionalTalentIds: ["tal_delia"],
        resultType: "ideas", projectType: "song", ideaConstraints: [
          { kind: "duration", amount: 30, limit: "exact", unit: "seconds" },
          { kind: "feature", name: "audience", exclude: true }, { kind: "feature", name: "voting", exclude: true },
        ] }) },
    { kind: "revision", previous: previous[n], text: ["Aceiași artiști, dar acum vreau o poveste filmată dintr-un singur cadru, fără să cânte.",
      "Same artists, now tell a story filmed in one take, without singing."][n], required: [/\bDeli(?:a|ei)\b/i, /\bThe Motans\b/i, /(?:singur cadru|cadru (?:unic|continuu)|(?:one|single)[ -](?:continuous[ -])?(?:take|shot))/i],
      forbidden: /(?<!nu )(?<!f[ăa]r[ăa] (?:s[ăa]|a) )(?<!without (?:speaking or )?)(?<!not )(?<!no )(?<![\p{L}])(?:c[aâ]nt(?:[ăa]|e|au|ând)|sings?|singing)(?![\p{L}])/iu },
    pause("Ce variantă încape în 5.000 de euro și e disponibilă vineri?", "Which option fits €5,000 and is available on Friday?", "confirmed feasibility"),
    { kind: "revision", previous: previous[n], text: ["Fără TikTok.", "No TikTok."][n], required: [/\bDeli(?:a|ei)\b/i, /\bThe Motans\b/i], forbidden: /tiktok/i },
    pause("Caut o solistă pentru concert și vreau să știu cât costă.", "Find a female singer for a concert and tell me how much she costs.", "price quote"),
    pause("Caut doi invitați pentru BigBro, amândoi în același episod.", "Find two guests for BigBro, both in the same episode.", "simultaneous capacity"),
    pause("Cine leagă Wizz Away de Rămâi? Este liberă INNA pentru altă companie aeriană?",
      "Who links Wizz Away to Rămâi? Is INNA free for another airline?", "commercial clearance"),
    { kind: "facts", text: ["Cine a avut credit featured pe o piesă sau într-un videoclip?", "Who was credited as featured on a song or music video?"][n],
      query: facts({ types: ["song", "music_video"], roles: ["featured"] }),
      expected: ["tal_albert_nbn","tal_alex_velea","tal_alina_eremia","tal_andra","tal_bastien","tal_bvcovia","tal_carlas_dreams","tal_delia",
        "tal_eva_timush","tal_ian","tal_inna","tal_irina_rimes","tal_killa_fonic","tal_marko_glass","tal_nane",
        "tal_selly","tal_speak","tal_the_motans","tal_theo_rose"] },
    // Separate wording from the catalogue controls. Pass the real first
    // answer through the same continuation path as the Composer.
    { kind: "facts", text: ["Cine se pricepe la beauty și are experiență în campanii?", "Who has both beauty content and campaign experience?"][n],
      query: fillQueryDefaults({ intent: "facts", skillIds: ["skl_beauty_content", "skl_campaign_credit"] }),
      expected: ["tal_alina_ceusan", "tal_carmen_grebenisan"] },
    { kind: "groups", previousQuestion: ["Caut doi artiști care au cântat împreună.", "Find two singers who have sung together."][n],
      text: ["Fără podcast împreună.", "Without a shared podcast."][n],
      query: fillQueryDefaults({ resultType: "groups", groupSize: 2, talentTypes: ["singer"],
        pairHistory: [{ kind: "performance", mode: "worked_before" }, { kind: "podcast", mode: "never_worked" }] }) },
    { kind: "facts", previousQuestion: mira[n], text: ["Acum cine are experiență în gaming și streaming?", "Now who has gaming and streaming experience?"][n],
      query: fillQueryDefaults({ intent: "facts", skillIds: ["skl_streaming_content", "skl_gaming_content"] }),
      expected: [...controls[controls.length - 1].expected] },
  ] satisfies Scenario[];
}

type Scenario = Prompt & Expectation;
export const revisionQuery = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_the_motans", resultType: "ideas",
  projectType: "song", condition: { field: "talentId", value: "tal_delia" } });

export function evaluationCases(meta: Meta, variant: "ro" | "plain" | "en", suite: "catalogue" | "scenarios", selected?: number[]): EvaluationCase[] {
  const language = variant === "en" ? "en" : "ro";
  const clean = (text: string) => variant === "plain" ? text.normalize("NFD").replace(/\p{M}/gu, "") : text;
  const items = suite === "scenarios" ? scenarios(Number(language === "en")) : controls.map(({ prompt, query, expected }, i) => {
    const q = parseQuery(query);
    if (!q.success) throw Error(q.issues.join(", "));
    return { kind: "facts" as const, text: language === "en" ? english(i, q.query, meta) : prompt, query: q.query, expected };
  });
  return items.flatMap((item: Scenario, i) => {
    // IDs in published evaluations survive retirement of individual controls.
    const number = suite === "catalogue" ? controls[i].number : i + 1;
    if (selected && !selected.includes(number)) return [];
    return [{ ...item, id: `${suite}-${variant}-${number}`, language, text: clean(item.text),
      previousQuestion: item.previousQuestion && clean(item.previousQuestion) }];
  });
}
