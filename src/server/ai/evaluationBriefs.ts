import type { Language, ScopeReason } from "../../shared/api";
import type { Condition, HistoryFilter } from "../../shared/condition";
import type { PitchConstraint } from "../../shared/pitchConstraints";
import { parseQuery, type Query, type TalentProjectRequest } from "../../shared/query";

type Input = Partial<Query>;
type Scenario = [Language, string, Input | ScopeReason, string?];
type Topic = "factual" | "casting" | "creative" | "commercial";
export type Brief = {
  id: string; family: string; number: number; topic: Topic; set: "diagnostic" | "control";
  language: Language; text: string; previousQuestion?: string;
} & ({ kind: "brief"; query: Query } | { kind: "pause"; reason: ScopeReason });

const facts = (input: Input): Input => ({ intent: "facts", ...input });
const history = (h: HistoryFilter): Condition => ({ history: h });
const credits = (h: HistoryFilter) => facts({ condition: history(h) });
const projects = (talentId: string, kind: TalentProjectRequest["kind"], extra: Partial<TalentProjectRequest> = {}) =>
  facts({ projectFacts: { talentId, kind, ...extra } });
const anchor = (anchorId: string, input: Input = {}): Input => ({ anchorType: "talent", anchorId, ...input });
const groups = (input: Input): Input => ({ resultType: "groups", ...input });
const idea = (ids: string[], projectType: Query["projectType"], ...ideaConstraints: PitchConstraint[]) =>
  anchor(ids[0], { additionalTalentIds: ids.slice(1), resultType: "ideas", projectType,
    ...(ideaConstraints.length && { ideaConstraints }) });
const seconds = (amount: number): PitchConstraint => ({ kind: "duration", amount, limit: "exact", unit: "seconds" });
const episode = (projectId: string): Condition => history({ projectId, scope: "descendants", types: ["episode"], roles: ["guest"] });
const live: Condition = { field: "skillIds", value: "skl_live_singing" };
const nibiru = { projectId: "prj_nibiru", scope: "descendants" } as const;

// Assign entire families before any tuning. IDs are permanent even if families move.
function family(start: number, topic: Topic, name: string, set: Brief["set"], cases: Scenario[]): Brief[] {
  return cases.map(([language, text, input, previousQuestion], i) => {
    const number = start + i;
    const base = { number, id: "brief-" + number, family: name, topic, set, language, text, previousQuestion };
    if (typeof input === "string") return { ...base, kind: "pause", reason: input };
    const q = parseQuery(input);
    if (!q.success) throw Error(base.id + " " + q.issues.join(", "));
    return { ...base, kind: "brief", query: q.query };
  });
}

export const briefs = [
  ...family(1, "factual", "programme counts", "diagnostic", [
    ["ro", "Cine are exact două programe NIBIRU în catalog?", credits({ ...nibiru, min: 2, max: 2 })],
    ["en", "Who appears in four or more NIBIRU programmes?", credits({ ...nibiru, min: 4 })],
    ["ro", "Cine apare in minimum doua si maximum cinci programe NIBIRU?", credits({ ...nibiru, min: 2, max: 5 })],
    ["ro", "Cine din casă apare într-un singur program NIBIRU?", { ...credits({ ...nibiru, min: 1, max: 1 }), includeExternal: false }],
    ["en", "Narrow that to at least six programmes.", credits({ ...nibiru, min: 6 }), "Who appears in NIBIRU programmes?"],
  ]),
  ...family(6, "factual", "dated recordings", "diagnostic", [
    ["en", "Which songs feature Delia as a performer before 2020?", projects("tal_delia", "songs", { to: "2019-12-31" })],
    ["ro", "Pe ce piese a cântat Smiley din 2021 încoace?", projects("tal_smiley", "songs", { from: "2021-01-01" })],
    ["ro", "Doar în 2019.", projects("tal_delia", "songs", { from: "2019-01-01", to: "2019-12-31" }), "Pe ce piese cântă Delia?"],
    ["en", "What did Petre Ștefan and Albert NBN sing together in 2023?", projects("tal_petre_stefan", "songs", { withTalentId: "tal_albert_nbn", from: "2023-01-01", to: "2023-12-31" })],
    ["ro", "Pe ce piese au cantat The Motans si Delia inainte de 2018?", projects("tal_the_motans", "songs", { withTalentId: "tal_delia", to: "2017-12-31" })],
  ]),
  ...family(11, "factual", "alias pairs", "diagnostic", [
    ["ro", "Ce legătură are ConnectR cu Alex Velea?", projects("tal_connect_r", "relationship", { withTalentId: "tal_alex_velea" })],
    ["en", "How is Alex Cotoi connected to Minelli?", projects("tal_sickotoy", "relationship", { withTalentId: "tal_minelli" })],
    ["ro", "Ce legatura are SICKOTOY cu Irina Rimes?", projects("tal_sickotoy", "relationship", { withTalentId: "tal_irina_rimes" })],
    ["en", "What links Carla’s Dreams and INNA?", projects("tal_carlas_dreams", "relationship", { withTalentId: "tal_inna" })],
    ["ro", "Ce legătură există între Andra Gogan și Andra?", projects("tal_andra_gogan", "relationship", { withTalentId: "tal_andra" })],
  ]),
  ...family(16, "factual", "credit roles", "diagnostic", [
    ["ro", "Cine are rol de regizor pe cel puțin două videoclipuri?", credits({ types: ["music_video"], roles: ["director"], min: 2 })],
    ["en", "Who has a producer credit on a song released as a finished project?", credits({ types: ["song"], roles: ["producer"], status: "finished" })],
    ["ro", "Cine apare ca artist principal pe o piesă din 2025?", credits({ types: ["song"], roles: ["lead"], from: "2025-01-01", to: "2025-12-31" })],
    ["en", "Who hosted at least four episodes?", credits({ types: ["episode"], roles: ["host", "co_host"], min: 4 })],
    ["ro", "Cine are un credit de invitat pe un episod înainte de 2024?", credits({ types: ["episode"], roles: ["guest"], to: "2023-12-31" })],
  ]),
  ...family(21, "factual", "profile logic", "diagnostic", [
    ["ro", "Cine are atât skill de dans cât și de cântat live?", facts({ skillIds: ["skl_dancing", "skl_live_singing"] })],
    ["en", "Who has either the songwriting skill or the live singing skill?", facts({ condition: { or: [live, { field: "skillIds", value: "skl_songwriting" }] } })],
    ["ro", "Cine are TikTok dar nu YouTube?", facts({ platforms: ["tiktok"], condition: { not: { field: "platforms", value: "youtube" } } })],
    ["ro", "Cine din Global Records are Instagram sau YouTube?", facts({ divisionIds: ["div_global_records"], platforms: ["instagram", "youtube"] })],
    ["en", "Only those with live singing skills too.", facts({ platforms: ["instagram"], skillIds: ["skl_live_singing"] }), "Who is on Instagram?"],
  ]),
  ...family(26, "factual", "filmography", "diagnostic", [
    ["ro", "În ce filme a jucat Micutzu?", projects("tal_micutzu", "films", { castOnly: true })],
    ["en", "Which films credit Selly in any role?", projects("tal_selly", "films")],
    ["ro", "In ce filme a jucat Andra Gogan?", projects("tal_andra_gogan", "films", { castOnly: true })],
    ["en", "Which films did Codin Maticiuc act in since 2020?", projects("tal_codin_maticiuc", "films", { castOnly: true, from: "2020-01-01" })],
    ["ro", "Cine are skill-ul de producție de film?", facts({ skillIds: ["skl_film_production"] })],
  ]),
  ...family(31, "factual", "show intersections", "control", [
    ["ro", "Cine a fost invitat la Testul Poligraf și la Fain & Simplu?", facts({ condition: { and: [episode("prj_testul_poligraf"), episode("prj_fain_si_simplu")] } })],
    ["en", "Who was a guest on Fain & Simplu but never a guest on Acasă la Măruță?", facts({ condition: { and: [episode("prj_fain_si_simplu"), { not: episode("prj_acasa_la_maruta") }] } })],
    ["ro", "Cine a fost invitat fie la Testul Poligraf, fie la Acasa la Maruta?", facts({ condition: { or: [episode("prj_testul_poligraf"), episode("prj_acasa_la_maruta")] } })],
    ["en", "Who was a guest on both Acasă la Măruță and Testul Poligraf?", facts({ condition: { and: [episode("prj_acasa_la_maruta"), episode("prj_testul_poligraf")] } })],
    ["ro", "Dintre ei, cine n-a fost invitat la Testul Poligraf?", facts({ condition: { and: [episode("prj_fain_si_simplu"), { not: episode("prj_testul_poligraf") }] } }), "Cine a fost invitat la Fain & Simplu?"],
  ]),
  ...family(36, "factual", "unsupported relationships", "control", [
    ["en", "Who personally asked Smiley to record with Andra?", "pair_history"],
    ["ro", "Pe cine a înfruntat Theo Zeciu la Testul Poligraf?", "pair_history"],
    ["en", "Who was Selly’s opponent on Testul Poligraf?", "pair_history"],
    ["ro", "Cine l-a invitat personal pe Albert NBN la studio pentru Penthouse?", "pair_history"],
    ["ro", "Care a fost adversarul Andrei Gogan la Testul Poligraf?", "pair_history"],
  ]),
  ...family(41, "casting", "connection preferences", "diagnostic", [
    ["ro", "Recomandă-i INNEI un colaborator, favorizează colaborările directe anterioare.", anchor("tal_inna", { connectionPreference: "proven" })],
    ["en", "Suggest someone for Minelli, favouring a mutual collaborator.", anchor("tal_minelli", { connectionPreference: "discovery" })],
    ["ro", "Caut un partener pentru Smiley, tratează egal legăturile directe și indirecte.", anchor("tal_smiley", { connectionPreference: "balanced" })],
    ["en", "Prefer proven chemistry instead.", anchor("tal_delia", { connectionPreference: "proven" }), "Suggest a partner for Delia."],
    ["ro", "Recomanda-mi pentru MIRA pe cineva printr-un colaborator comun, ca preferinta.", anchor("tal_mira", { connectionPreference: "discovery" })],
  ]),
  ...family(46, "casting", "distinct positions", "diagnostic", [
    ["ro", "Vreau un duo cu o gazdă și un comediant, persoane diferite.", groups({ roleSlots: ["host", "comedian"] })],
    ["en", "Build a trio with a host, a guest and a comedian, one role each.", groups({ groupSize: 3, roleSlots: ["host", "guest", "comedian"] })],
    ["ro", "Caut un duo, unul cu skill de cântat live, celălalt cu skill de dans.", groups({ positions: [live, { field: "skillIds", value: "skl_dancing" }] })],
    ["en", "Find two people, a YouTuber and a singer, one of each.", groups({ positions: [{ field: "talentTypes", value: "youtuber" }, { field: "talentTypes", value: "singer" }] })],
    ["ro", "Un trio cu Delia, plus o gazdă și un invitat.", anchor("tal_delia", groups({ groupSize: 3, roleSlots: ["host", "guest"] }))],
  ]),
  ...family(51, "casting", "member counts", "diagnostic", [
    ["ro", "Un trio cu exact două persoane cu skill de cântat live.", groups({ groupSize: 3, groupConditions: [{ count: 2, operator: "exactly", condition: live }] })],
    ["en", "Suggest a duo with at least one member skilled at singing live.", groups({ groupConditions: [{ count: 1, operator: "at_least", condition: live }] })],
    ["ro", "Un trio cu INNA și cel puțin un alt membru cu skill de cântat live.", anchor("tal_inna", groups({ groupSize: 3, groupConditions: [{ count: 1, operator: "at_least", condition: live }] }))],
    ["en", "Build a trio with at most one external member.", groups({ groupSize: 3, groupConditions: [{ count: 1, operator: "at_most", condition: { field: "external", value: "yes" } }] })],
    ["ro", "Propune un duo cu exact un membru cu profil pe TikTok.", groups({ groupConditions: [{ count: 1, operator: "exactly", condition: { field: "platforms", value: "tiktok" } }] })],
  ]),
  ...family(56, "casting", "placement", "diagnostic", [
    ["en", "Which existing project could host Theo Rose and Smiley?", anchor("tal_theo_rose", { resultType: "projects", additionalTalentIds: ["tal_smiley"] })],
    ["ro", "In ce proiect existent s-ar potrivi Dracea si Micutzu?", anchor("tal_dracea", { resultType: "projects", additionalTalentIds: ["tal_micutzu"] })],
    ["ro", "La ce proiect existent poate participa Andra Gogan?", anchor("tal_andra_gogan", { resultType: "projects" })],
    ["en", "Where could Connect R join as a guest?", anchor("tal_connect_r", { resultType: "projects", roles: ["guest"] })],
    ["ro", "În ce proiect existent i-ai pune pe Selly, Theo Zeciu și Gami?", anchor("tal_selly", { resultType: "projects", additionalTalentIds: ["tal_theo_zeciu", "tal_gami"] })],
  ]),
  ...family(61, "casting", "pair exclusions", "control", [
    ["ro", "Caut doi cântăreți fără piese sau videoclipuri cântate împreună.", groups({ talentTypes: ["singer"], pairHistory: [{ kind: "performance", mode: "never_worked" }] })],
    ["en", "Recommend a trio in which no two members have done a podcast together.", groups({ groupSize: 3, pairHistory: [{ kind: "podcast", mode: "never_worked" }] })],
    ["ro", "Doi oameni care au făcut un podcast împreună dar nu au cântat împreună.", groups({ pairHistory: [{ kind: "podcast", mode: "worked_before" }, { kind: "performance", mode: "never_worked" }] })],
    ["en", "Suggest a duo with Smiley who have never sung together.", anchor("tal_smiley", groups({ pairHistory: [{ kind: "performance", mode: "never_worked" }] }))],
    ["ro", "Doar perechi care nu au făcut niciun podcast împreună.", groups({ talentTypes: ["youtuber"], pairHistory: [{ kind: "podcast", mode: "never_worked" }] }), "Recomandă-mi un duo de YouTuberi."],
  ]),
  ...family(66, "creative", "recording concepts", "diagnostic", [
    ["ro", "O idee de piesă nouă pentru MIRA și Smiley.", idea(["tal_mira", "tal_smiley"], "song")],
    ["en", "Invent a new duet for INNA and Minelli.", idea(["tal_inna", "tal_minelli"], "song")],
    ["ro", "O idee de videoclip cu ConnectR si Alex Velea.", idea(["tal_connect_r", "tal_alex_velea"], "music_video")],
    ["en", "A new song idea for Delia, Andra and Theo Rose.", idea(["tal_delia", "tal_andra", "tal_theo_rose"], "song")],
    ["ro", "Mai bine un videoclip.", idea(["tal_irina_rimes", "tal_the_motans"], "music_video"), "Propune o piesă nouă cu Irina Rimes și The Motans."],
  ]),
  ...family(71, "creative", "live concepts", "diagnostic", [
    ["en", "Suggest a new concert concept for Delia and Smiley.", idea(["tal_delia", "tal_smiley"], "live_show")],
    ["ro", "Un concept de concert pentru Andra și INNA.", idea(["tal_andra", "tal_inna"], "live_show")],
    ["ro", "Propune un show live nou cu Micutzu si Dracea.", idea(["tal_micutzu", "tal_dracea"], "live_show")],
    ["en", "Create a live show concept with Selly, Gami and Theo Zeciu.", idea(["tal_selly", "tal_gami", "tal_theo_zeciu"], "live_show")],
    ["ro", "O idee de concert cu Petre Ștefan și Albert NBN.", idea(["tal_petre_stefan", "tal_albert_nbn"], "live_show")],
  ]),
  ...family(76, "creative", "duration limits", "control", [
    ["ro", "Un duet nou de 45 de secunde pentru Delia și MIRA.", idea(["tal_delia", "tal_mira"], "song", seconds(45))],
    ["en", "A 20-second music video idea for Smiley and INNA.", idea(["tal_smiley", "tal_inna"], "music_video", seconds(20))],
    ["ro", "Propune un videoclip de 60 de secunde cu Antonia și Alex Velea.", idea(["tal_antonia", "tal_alex_velea"], "music_video", seconds(60))],
    ["en", "Give Minelli and Andra a 90-second duet concept.", idea(["tal_minelli", "tal_andra"], "song", seconds(90))],
    ["ro", "O piesă nouă de 2 minute pentru BVCOVIA și RAVA.", idea(["tal_bvcovia", "tal_rava"], "song", { kind: "duration", amount: 2, unit: "minutes", limit: "exact" })],
  ]),
  ...family(81, "creative", "staging constraints", "control", [
    ["ro", "Videoclip nou cu Delia și Smiley fără dialog.", idea(["tal_delia", "tal_smiley"], "music_video", { kind: "feature", name: "dialogue", exclude: true })],
    ["en", "A new music video for MIRA and INNA in one take.", idea(["tal_mira", "tal_inna"], "music_video", { kind: "feature", name: "oneTake", exclude: false })],
    ["ro", "Un show live nou cu Selly și Zbir fără vot.", idea(["tal_selly", "tal_zbir"], "live_show", { kind: "feature", name: "voting", exclude: true })],
    ["en", "Invent a live show with Micutzu and Selly without an audience.", idea(["tal_micutzu", "tal_selly"], "live_show", { kind: "feature", name: "audience", exclude: true })],
    ["ro", "Propune un videoclip cu Smiley și Connect-R fără voiceover.", idea(["tal_smiley", "tal_connect_r"], "music_video", { kind: "feature", name: "voiceover", exclude: true })],
  ]),
  ...family(86, "commercial", "campaign skills", "diagnostic", [
    ["ro", "Cine are skill de campanii telecom și cont de Instagram?", facts({ skillIds: ["skl_telecom_campaign"], platforms: ["instagram"] })],
    ["en", "Who has both the beauty campaign skill and an Instagram profile?", facts({ skillIds: ["skl_beauty_campaign"], platforms: ["instagram"] })],
    ["ro", "Cine din GTU are skill-ul de experiență în campanii?", facts({ skillIds: ["skl_campaign_credit"], divisionIds: ["div_global_talent_united"] })],
    ["ro", "Doar cei cu TikTok.", facts({ skillIds: ["skl_campaign_credit"], platforms: ["tiktok"] }), "Cine are skill de experiență în campanii?"],
    ["en", "Who has the fashion content skill and campaign experience skill?", facts({ skillIds: ["skl_fashion_content", "skl_campaign_credit"] })],
  ]),
  ...family(91, "commercial", "fees", "diagnostic", [
    ["en", "What does Theo Rose charge for one campaign post?", "price"],
    ["ro", "Care e tariful lui Selly pentru o reclamă?", "price"],
    ["ro", "Cat ar costa o aparitie a Deliei la un eveniment privat?", "price"],
    ["en", "How much does Minelli charge for an endorsement?", "price"],
    ["ro", "Și cât costă un concert cu ea?", "price", "Unde s-ar potrivi INNA?"],
  ]),
  ...family(96, "commercial", "clearance", "control", [
    ["en", "Is Smiley contractually free to promote a competing phone network?", "feasibility"],
    ["ro", "Poți confirma că Delia nu are exclusivitate cu o bancă?", "feasibility"],
    ["en", "Can we guarantee that INNA is free of conflicting sponsorships?", "feasibility"],
    ["ro", "Care dintre ei e sigur disponibil vineri și încape în 2000 de euro?", "feasibility", "Propune o pereche de prezentatori."],
    ["ro", "Este Selly liber de contracte cu alte mărci auto?", "feasibility"],
  ]),
];
