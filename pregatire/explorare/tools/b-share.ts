// Agent B: cât din scor (și din diferențele dintre candidați) vine din etichete editoriale vs credite reale.
// Var(S) = Σ Cov(c_i, S): cota fiecărei componente din varianța scorului, pe lista completă de candidați.
import { loadData, run, q } from "./b-common";
import { scenarios } from "./b-ties";
import { COMPONENTS } from "../../../src/shared/opportunity";
import { whyFirst } from "../../../src/components/compare";
import type { QueryInput } from "../../../src/shared/query";

const KIND: Record<string, string> = { audience: "editorial", genre: "editorial", skills: "editorial", roles: "editorial",
  platform: "editorial", connection: "credite", experience: "credite", home: "divizie" };

(async () => {
  const { data } = await loadData();
  const fams: Record<string, { cov: Record<string, number>; mean: Record<string, number>; top: Record<string, number>; n: number; first: Record<string, number>; firstN: number; equal: number; ceiling: number }> = {};
  for (const [fam, , input] of scenarios(data)) {
    if (fam.startsWith("fără")) continue;
    const people = fam.endsWith("people");
    const a = run(q({ ...input, limit: people ? 1000 : 10 } as QueryInput), data);
    const ops = a.opportunities; if (ops.length < 2) continue;
    const f = (fams[fam] ??= { cov: {}, mean: {}, top: {}, n: 0, first: {}, firstN: 0, equal: 0, ceiling: 0 });
    f.n++;
    const S = ops.map((o) => o.score); const mS = S.reduce((x, y) => x + y, 0) / S.length;
    const varS = S.reduce((x, s) => x + (s - mS) ** 2, 0) / S.length || 1;
    for (const c of COMPONENTS) {
      const P = ops.map((o) => o.reasons.find((r) => r.component === c)!.points);
      const mP = P.reduce((x, y) => x + y, 0) / P.length;
      const cov = P.reduce((x, p, i) => x + (p - mP) * (S[i] - mS), 0) / P.length;
      f.cov[c] = (f.cov[c] ?? 0) + cov / varS;
      f.mean[c] = (f.mean[c] ?? 0) + mP;
      f.top[c] = (f.top[c] ?? 0) + P[0];
    }
    const w = whyFirst(ops[0], ops[1]);
    if (w.equal) f.equal++; else { f.firstN++; for (const r of w.ahead.slice(0, 1)) f.first[r.component] = (f.first[r.component] ?? 0) + 1; }
  }
  for (const [fam, f] of Object.entries(fams)) {
    console.log(`\n## ${fam} (${f.n} căutări${fam.endsWith("people") ? ", toți candidații" : ", top 10"})`);
    const row = (o: Record<string, number>, d: number, pct = false) => COMPONENTS.map((c) => `${c}=${pct ? Math.round(100 * o[c] / d) + "%" : (o[c] / d).toFixed(1)}`).join(" ");
    console.log("puncte medii:", row(f.mean, f.n));
    console.log("puncte nr.1 :", row(f.top, f.n));
    console.log("cota din varianța scorului:", row(f.cov, f.n, true));
    const byKind: Record<string, number> = {};
    for (const c of COMPONENTS) byKind[KIND[c]] = (byKind[KIND[c]] ?? 0) + f.cov[c] / f.n;
    console.log("pe tip:", Object.entries(byKind).map(([k, v]) => `${k}=${Math.round(100 * v)}%`).join(" "));
    const meanKind: Record<string, number> = {};
    for (const c of COMPONENTS) meanKind[KIND[c]] = (meanKind[KIND[c]] ?? 0) + f.mean[c] / f.n;
    console.log("puncte medii pe tip:", Object.entries(meanKind).map(([k, v]) => `${k}=${v.toFixed(1)}`).join(" "));
    console.log(`„De ce primul”: egal ${f.equal}; altfel prima componentă „Mai bine”:`, JSON.stringify(f.first));
  }
})();
