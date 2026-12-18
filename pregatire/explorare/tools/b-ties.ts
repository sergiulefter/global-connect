// Agent B: egalități și putere de discriminare pe toate Anchor-ele. Read-only, Engine direct.
// npx tsx pregatire/explorare/tools/b-ties.ts [--json out.json]
import { writeFileSync } from "node:fs";
import { loadData, q, run } from "./b-common";
import type { QueryInput } from "../../../src/shared/query";
import type { ActiveData } from "../../../src/shared/activeData";
import { COMPONENTS } from "../../../src/shared/opportunity";

type Row = { family: string; label: string; n: number; top: number | null; tiesTop: number; top3Tie: boolean;
  distinctTop10: number; tiedInTop10: number; constant: string[]; scores: number[]; spread: number };

export function measure(data: ActiveData, family: string, label: string, input: QueryInput, full = true): Row {
  const query = q({ ...input, limit: full && input.resultType !== "groups" ? 1000 : 10 } as QueryInput);
  const a = run(query, data);
  const ops = a.opportunities;
  const scores = ops.map((o) => o.score);
  const top10 = scores.slice(0, 10);
  const count = (s: number) => top10.filter((x) => x === s).length;
  const constant = COMPONENTS.filter((c) => {
    const vals = new Set(ops.map((o) => o.reasons.find((r) => r.component === c)!.points));
    return ops.length > 1 && vals.size === 1;
  }).map((c) => `${c}=${ops[0]?.reasons.find((r) => r.component === c)!.points}`);
  return { family, label, n: ops.length, top: scores[0] ?? null, tiesTop: scores.filter((s) => s === scores[0]).length,
    top3Tie: new Set(scores.slice(0, 3)).size < Math.min(3, scores.length), distinctTop10: new Set(top10).size,
    tiedInTop10: top10.filter((s) => count(s) > 1).length, constant, scores: top10, spread: (scores[0] ?? 0) - (scores[scores.length - 1] ?? 0) };
}

export function scenarios(data: ActiveData): [string, string, QueryInput][] {
  const s: [string, string, QueryInput][] = [];
  for (const t of data.talents) s.push(["talent·people", t.name, { anchorType: "talent", anchorId: t.id }]);
  for (const t of data.talents) s.push(["talent·groups2", t.name, { anchorType: "talent", anchorId: t.id, resultType: "groups", groupSize: 2 }]);
  const withRoles = new Set(data.projectRoles.map((r) => r.projectId));
  for (const p of data.projects.filter((p) => withRoles.has(p.id) || p.type === "video_series"))
    s.push(["project·people", p.title, { anchorType: "project", anchorId: p.id }]);
  for (const g of data.genres) s.push(["genre·people", g.nameRo, { anchorType: "genre", anchorId: g.id }]);
  for (const g of data.audienceSegments) s.push(["segment·people", g.nameRo, { anchorType: "segment", anchorId: g.id }]);
  for (const b of data.brands) s.push(["brand·people", b.name, { anchorType: "brand", anchorId: b.id }]);
  s.push(["fără Anchor", "groups2", { anchorType: null, anchorId: null }]);
  s.push(["fără Anchor", "groups3", { anchorType: null, anchorId: null, groupSize: 3 }]);
  for (const pt of ["song", "music_video", "video_series", "brand_campaign", "film", "live_show"] as const)
    s.push(["fără Anchor", `people·${pt}`, { anchorType: null, anchorId: null, resultType: "people", projectType: pt }]);
  s.push(["fără Anchor", "people·nimic", { anchorType: null, anchorId: null, resultType: "people" }]);
  s.push(["fără Anchor", "groups3·video_series", { anchorType: null, anchorId: null, groupSize: 3, projectType: "video_series" }]);
  return s;
}

if (process.argv[1]?.endsWith("b-ties.ts")) (async () => {
  const { data } = await loadData();
  const rows = scenarios(data).map(([f, l, i]) => measure(data, f, l, i));
  const fams = [...new Set(rows.map((r) => r.family))];
  for (const f of fams) {
    const rs = rows.filter((r) => r.family === f && r.n > 0);
    const tie = rs.filter((r) => r.tiesTop > 1).length;
    const t3 = rs.filter((r) => r.top3Tie).length;
    const avgDistinct = (rs.reduce((a, r) => a + r.distinctTop10, 0) / rs.length).toFixed(1);
    const avgTied = (rs.reduce((a, r) => a + r.tiedInTop10, 0) / rs.length).toFixed(1);
    const constCount: Record<string, number> = {};
    for (const r of rs) for (const c of r.constant) constCount[c] = (constCount[c] ?? 0) + 1;
    const tops = rs.map((r) => r.top!).sort((a, b) => a - b);
    console.log(`\n## ${f}: ${rs.length} căutări (goale: ${rows.filter((r) => r.family === f && r.n === 0).length})`);
    console.log(`egalitate pe locul 1: ${tie}/${rs.length}; egalitate în top 3: ${t3}/${rs.length}; scoruri distincte în top 10 (medie): ${avgDistinct}; Opportunities din top 10 la egalitate cu alta (medie): ${avgTied}`);
    console.log(`scor nr.1: min ${tops[0]} median ${tops[Math.floor(tops.length / 2)]} max ${tops[tops.length - 1]}; mărime egalitate pe locul 1 max ${Math.max(...rs.map((r) => r.tiesTop))}`);
    console.log(`componente constante la toți candidații (în câte căutări): ${JSON.stringify(constCount)}`);
  }
  console.log("\n## detalii (primele 10 scoruri)");
  for (const r of rows) if (!r.family.startsWith("talent")) console.log(`${r.family} | ${r.label} | n=${r.n} | top=${r.top} x${r.tiesTop} | ${r.scores.join(",")} | const: ${r.constant.join(" ")}`);
  const big = rows.filter((r) => r.family === "talent·people").sort((a, b) => b.tiesTop - a.tiesTop).slice(0, 8);
  console.log("\n## talent·people cu cele mai mari egalități", big.map((r) => `${r.label}: ${r.top} x${r.tiesTop}`).join("; "));
  const i = process.argv.indexOf("--json"); if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(rows, null, 1));
})();
