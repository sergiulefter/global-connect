// Agent B: cazurile concrete din predare §6, direct pe Engine (fără model). Read-only.
import { loadData, q, run, names, pts } from "./b-common";
import { indexData } from "../../../src/engine/indexData";
import type { QueryInput } from "../../../src/shared/query";
import type { ActiveData } from "../../../src/shared/activeData";

(async () => {
  const { data } = await loadData();
  const n = names(data);
  const idx = indexData(data, "2026-12-18");
  const proj = (id: string) => { const p = idx.project(id); return `${p.title} [${p.type}${p.parentId ? " < " + n.p(p.parentId) : ""}] cast=${idx.teamOn(id).size}`; };
  const show = (label: string, input: QueryInput, k = 6, d: ActiveData = data) => {
    const a = run(q(input), d);
    console.log(`\n### ${label}  (total ${a.opportunities.length}, hidden ${JSON.stringify(a.hidden)}, warnings ${a.warnings})`);
    for (const o of a.opportunities.slice(0, k)) {
      console.log(`- ${o.members.map((m) => `${m.name}(${m.type},${m.reach ?? "?"}${m.isExternal ? ",ext" : ""})`).join(" + ")} = ${o.score} | ${pts(o)} | risks ${o.risks.map((r) => r.code + ":" + ("talentIds" in r.params ? r.params.talentIds.map(n.t).join("/") : "")).join(",")}`);
      for (const p of o.connectionPaths) console.log(`    path ${n.t(p.fromId)} -> ${n.t(p.toId)} d=${p.distance} via=${p.viaTalentId ? n.t(p.viaTalentId) : "-"} | ${p.projectIds.map(proj).join(" ; ")}`);
    }
    return a;
  };

  // 1. reach_gap
  console.log("\n## reach_gap");
  let cards = 0, withGap = 0; const perAnchor: [string, number, number][] = [];
  for (const t of data.talents) {
    const a = run(q({ anchorType: "talent", anchorId: t.id }), data);
    const g = a.opportunities.filter((o) => o.risks.some((r) => r.code === "reach_gap")).length;
    cards += a.opportunities.length; withGap += g; perAnchor.push([t.name + " (" + (t.reach ?? "?") + ")", g, a.opportunities.length]);
  }
  console.log(`Talent Anchor people top10: ${withGap}/${cards} carduri cu reach_gap; Anchor-e cu 10/10: ${perAnchor.filter((x) => x[1] === x[2]).length}; cu 0: ${perAnchor.filter((x) => x[1] === 0).length}`);
  console.log("10/10:", perAnchor.filter((x) => x[1] === x[2]).map((x) => x[0]).join(", "));
  const reaches = data.talents.map((t) => t.reach).filter((r): r is number => r !== null).sort((a, b) => a - b);
  console.log(`reach: min ${reaches[0]} p25 ${reaches[Math.floor(reaches.length / 4)]} median ${reaches[Math.floor(reaches.length / 2)]} p75 ${reaches[Math.floor(3 * reaches.length / 4)]} max ${reaches[reaches.length - 1]}`);
  let pairs = 0, gapPairs = 0;
  for (const a of reaches) for (const b of reaches) if (a < b) { pairs++; if (a * 10 < b) gapPairs++; }
  console.log(`perechi de Talente cu reach cunoscut: ${gapPairs}/${pairs} au reach_gap (${Math.round(100 * gapPairs / pairs)}%)`);

  // 2. Minte-mă frumos
  console.log("\nTeam Minte-mă frumos:", [...idx.teamOn("prj_minte_ma_frumos_selly")].map(n.t), "segments:", [...idx.projectSegments("prj_minte_ma_frumos_selly")], "genres:", [...idx.projectGenres("prj_minte_ma_frumos_selly")]);
  show("Minte-mă frumos, people (implicit)", { anchorType: "project", anchorId: "prj_minte_ma_frumos_selly", limit: 3 }, 5);
  show("Minte-mă frumos, roles guest (query-ul modelului)", { anchorType: "project", anchorId: "prj_minte_ma_frumos_selly", roles: ["guest"] }, 10);

  // 3. Comedie grupuri de 3 / George Tănase + Bobonete + Cortea
  const g = show("Grupuri de 3, Comedie (fără Anchor)", { anchorType: null, anchorId: null, resultType: "groups", groupSize: 3, genreIds: ["gen_comedy"] }, 4);
  const trio = g.opportunities.find((o) => ["tal_george_tanase", "tal_mihai_bobonete", "tal_nelu_cortea"].every((id) => o.members.some((m) => m.id === id)));
  console.log("trio TĂNASE+BOBONETE+CORTEA în top 10:", !!trio);
  for (const [a, b] of [["tal_george_tanase", "tal_mihai_bobonete"], ["tal_george_tanase", "tal_nelu_cortea"], ["tal_mihai_bobonete", "tal_nelu_cortea"]]) {
    console.log(`  ${n.t(a)} & ${n.t(b)}: direct ${idx.sharedProjects(a, b).map(proj)}; comuni: ${[...idx.collaboratorsOf(a)].filter((x) => idx.collaboratorsOf(b).has(x)).map(n.t).join(", ")}`);
  }
  for (const id of ["tal_catalin_bordea", "tal_puya"]) console.log(`  cercul lui ${n.t(id)}: ${idx.collaboratorsOf(id).size} colaboratori direcți`);
  for (const id of ["tal_george_tanase", "tal_mihai_bobonete", "tal_nelu_cortea"]) {
    const ps = [...idx.projectsOf(id)].filter((p) => idx.history.direct(p) && idx.teamOn(p).has(id));
    console.log(`  credite directe ${n.t(id)}: ${ps.map((p) => `${proj(p)} {${[...idx.teamOn(p)].filter((x) => x !== id).map(n.t).join(",")}}`).join(" | ")}`);
  }

  // 4. INNA, piesă, never_worked
  const inna = show("INNA, piesă, never_worked", { anchorType: "talent", anchorId: "tal_inna", projectType: "song", collaboration: "never_worked" }, 6);
  const innaDirect = [...idx.collaboratorsOf("tal_inna")];
  console.log("colaboratori direcți INNA:", innaDirect.map(n.t).join(", "));
  const innaAll = new Set(data.projectTalents.filter((r) => r.talentId === "tal_inna").map((r) => r.projectId));
  for (const o of inna.opportunities) {
    const id = o.members[0].id;
    const any = data.projectTalents.filter((r) => r.talentId === id && innaAll.has(r.projectId)).map((r) => proj(r.projectId));
    if (any.length) console.log(`  !! ${n.t(id)} apare cu INNA pe: ${any.join(" | ")}`);
  }
  console.log("DOMINO:", JSON.stringify(data.talents.find((t) => t.id === "tal_domino")), "genres", [...idx.genresOf("tal_domino")], "segs", [...idx.segmentsOf("tal_domino")], "plat", [...idx.platformsOf("tal_domino")], "roles", [...idx.rolesOf("tal_domino")]);
  console.log("INNA genres", [...idx.genresOf("tal_inna")], "segs", [...idx.segmentsOf("tal_inna")], "plat", [...idx.platformsOf("tal_inna")]);
  show("INNA, piesă, any (fără never_worked)", { anchorType: "talent", anchorId: "tal_inna", projectType: "song" }, 5);
  show("INNA, piesă, worked_before", { anchorType: "talent", anchorId: "tal_inna", projectType: "song", collaboration: "worked_before" }, 5);

  // 5. Testul Poligraf de mai multe ori
  const pf = run(q({ anchorType: null, anchorId: null, intent: "facts", resultType: "people",
    condition: { history: { projectId: "prj_testul_poligraf", scope: "descendants", roles: ["guest"], min: 2 } } } as never), data);
  console.log(`\n### Poligraf ≥2 (facts): ${pf.facts!.length} Talente, ordinea: ${pf.facts!.map((f) => `${n.t(f.talentId)}(${f.credits.length})`).join(", ")}`);
  for (const f of pf.facts!.slice(0, 4)) console.log(`  ${n.t(f.talentId)}: ${f.credits.map((c) => `${c.startDate} ${n.p(c.projectId)} [${c.type}${c.appearanceOnly ? "," + c.appearanceOnly : ""}] rol=${c.role}`).join(" | ")}`);

  // 6. Delia + The Motans
  const idea = show("Idee Delia + The Motans (fixed)", { anchorType: "talent", anchorId: "tal_delia", resultType: "ideas", additionalTalentIds: ["tal_the_motans"] } as never, 1);
  console.log("ideaType:", idea.opportunities[0]?.ideaType, "shared:", idx.sharedProjects("tal_delia", "tal_the_motans").map(proj));
  // aceeași pereche dacă n-ar fi lucrat niciodată împreună (scoatem creditele comune, în memorie)
  const shared = new Set(idx.sharedProjects("tal_delia", "tal_the_motans"));
  const without = { ...data, projectTalents: data.projectTalents.filter((r) => !(shared.has(r.projectId) && r.talentId === "tal_the_motans")) };
  show("Idee Delia + The Motans, FĂRĂ creditul comun (simulare)", { anchorType: "talent", anchorId: "tal_delia", resultType: "ideas", additionalTalentIds: ["tal_the_motans"], projectType: idea.opportunities[0]?.ideaType } as never, 1, without);
  show("Idee Delia + The Motans, preferință proven", { anchorType: "talent", anchorId: "tal_delia", resultType: "ideas", additionalTalentIds: ["tal_the_motans"], connectionPreference: "proven" } as never, 1);
  // Delia people: unde e The Motans?
  const dp = run(q({ anchorType: "talent", anchorId: "tal_delia", limit: 1000 } as never), data).opportunities;
  const pos = dp.findIndex((o) => o.id === "tal_the_motans");
  console.log(`Delia people: The Motans pe locul ${pos + 1} din ${dp.length} cu ${dp[pos]?.score} (nr.1 ${dp[0].members[0].name} ${dp[0].score}); ${pts(dp[pos])}`);
})();
