// Agent B: golirea valorilor demo, în memorie (dataset-template.md). Nimic nu se scrie în Store.
// npx tsx pregatire/explorare/tools/b-demo.ts
import { loadData, q, run, names, TODAY } from "./b-common";
import { scenarios } from "./b-ties";
import { activeDataSchema, type ActiveData } from "../../../src/shared/activeData";
import { checkRecordRules } from "../../../src/server/db/seedRules";
import { checkGraphRules } from "../../../src/server/db/graphRules";
import { interpretSystemMessage } from "../../../src/server/ai/interpretPrompt";
import type { QueryInput } from "../../../src/shared/query";

export function stripDemo(data: ActiveData): ActiveData {
  const drop = new Set(data.projects.filter((p) => p.type === "brand_campaign" || p.status === "proposed").map((p) => p.id));
  const keepP = <T extends { projectId: string }>(rows: T[]) => rows.filter((r) => !drop.has(r.projectId));
  return {
    ...data,
    talents: data.talents.map((t) => ({ ...t, fee: null })),
    projects: data.projects.filter((p) => !drop.has(p.id)).map((p) => ({ ...p, budget: null })),
    projectTalents: keepP(data.projectTalents), projectGenres: keepP(data.projectGenres),
    projectAudiences: keepP(data.projectAudiences), projectPlatforms: keepP(data.projectPlatforms),
    projectSkills: keepP(data.projectSkills), projectRoles: keepP(data.projectRoles),
    unavailability: [], exclusivities: [], restrictions: [],
    brands: [], brandAudiences: [],
  };
}

if (process.argv[1]?.endsWith("b-demo.ts")) (async () => {
  const { data } = await loadData();
  const clean = stripDemo(data);
  const n = names(data);
  // 1. Validare
  const z = activeDataSchema.safeParse(clean);
  console.log("Zod activeDataSchema:", z.success ? "ok" : z.error.issues.slice(0, 5));
  const rec = checkRecordRules(clean), graph = checkGraphRules(clean);
  console.log(`checkRecordRules: ${rec.length} probleme`, rec.slice(0, 6));
  console.log(`checkGraphRules: ${graph.length} probleme`, graph.slice(0, 12));
  const recBefore = checkRecordRules(data).length, graphBefore = checkGraphRules(data).length;
  console.log(`(înainte: record ${recBefore}, graph ${graphBefore})`);
  try { const p = interpretSystemMessage(clean, TODAY); console.log("prompt Interpret: ok,", p.length, "caractere vs", interpretSystemMessage(data, TODAY).length); }
  catch (e) { console.log("prompt Interpret: EROARE", String(e).slice(0, 300)); }
  const lostCredits = data.projectTalents.length - clean.projectTalents.length;
  const campaignTalents = new Set(data.projectTalents.filter((r) => data.projects.find((p) => p.id === r.projectId)?.type === "brand_campaign").map((r) => r.talentId));
  console.log(`credite pierdute: ${lostCredits}; Talente cu campanii fictive: ${[...campaignTalents].map(n.t).join(", ")}`);

  // 2. Clasamente înainte / după
  const fams: Record<string, { n: number; err: number; top1: number; overlap: number; tiesB: number; tiesA: number; risksB: Record<string, number>; risksA: Record<string, number>; unkB: number; unkA: number }> = {};
  const errs: string[] = [];
  for (const [fam, label, input] of scenarios(data)) {
    const f = (fams[fam] ??= { n: 0, err: 0, top1: 0, overlap: 0, tiesB: 0, tiesA: 0, risksB: {}, risksA: {}, unkB: 0, unkA: 0 });
    const query = q({ ...input, limit: 10 } as QueryInput);
    const before = run(query, data);
    let after;
    try { after = run(query, clean); } catch (e) { f.err++; errs.push(`${fam} ${label}: ${String(e).slice(0, 120)}`); continue; }
    f.n++;
    const b = before.opportunities, a = after.opportunities;
    if (b[0]?.id !== a[0]?.id) f.top1++;
    const sb = new Set(b.map((o) => o.id));
    f.overlap += a.filter((o) => sb.has(o.id)).length / Math.max(1, b.length);
    if (b.filter((o) => o.score === b[0]?.score).length > 1) f.tiesB++;
    if (a.filter((o) => o.score === a[0]?.score).length > 1) f.tiesA++;
    for (const o of b) for (const r of o.risks) f.risksB[r.code] = (f.risksB[r.code] ?? 0) + 1;
    for (const o of a) for (const r of o.risks) f.risksA[r.code] = (f.risksA[r.code] ?? 0) + 1;
    f.unkB += b.reduce((s, o) => s + o.unknowns.length, 0); f.unkA += a.reduce((s, o) => s + o.unknowns.length, 0);
  }
  for (const [fam, f] of Object.entries(fams))
    console.log(`\n${fam}: ${f.n} rulate, ${f.err} erori; nr.1 schimbat în ${f.top1}; suprapunere top 10 medie ${(100 * f.overlap / Math.max(1, f.n)).toFixed(0)}%; egalitate pe locul 1 ${f.tiesB} -> ${f.tiesA}; riscuri ${JSON.stringify(f.risksB)} -> ${JSON.stringify(f.risksA)}; unknowns ${f.unkB} -> ${f.unkA}`);
  console.log("\nerori:", errs.slice(0, 4), errs.length);

  // 3. Cazuri concrete: campanie (fără Anchor), Testul Poligraf cu buget, perioadă cu indisponibilitate, Brand
  const show = (label: string, input: QueryInput) => {
    for (const [tag, d] of [["înainte", data], ["după", clean]] as const) {
      try {
        const r = run(q(input), d);
        console.log(`${label} [${tag}] hidden=${JSON.stringify(r.hidden)} warnings=${r.warnings.join(",")} ` +
          r.opportunities.slice(0, 5).map((o) => `${o.members.map((m) => m.name).join("+")} ${o.score} [${o.risks.map((x) => x.code).join(",")}|${o.unknowns.map((x) => x.code).join(",")}]`).join("; "));
      } catch (e) { console.log(`${label} [${tag}] EROARE ${String(e).slice(0, 150)}`); }
    }
  };
  console.log("");
  show("campanie (people, brand_campaign)", { anchorType: null, anchorId: null, resultType: "people", projectType: "brand_campaign" });
  show("Testul Poligraf", { anchorType: "project", anchorId: "prj_testul_poligraf" });
  show("INNA feb. 2027", { anchorType: "talent", anchorId: "tal_inna", periodStart: "2027-02-12", periodEnd: "2027-02-14" });
  show("Alex Velea grup feb.", { anchorType: "talent", anchorId: "tal_alex_velea", resultType: "groups", periodStart: "2027-02-05", periodEnd: "2027-02-14" });
  show("Brand Kolvano", { anchorType: "brand", anchorId: "brd_kolvano" });
  show("Proiect propus serial", { anchorType: "project", anchorId: "prj_prop_serial_comedie" });
  show("buget 5000 fără Anchor", { anchorType: null, anchorId: null, resultType: "people", budget: 5000, projectType: "video_series" });
})();
