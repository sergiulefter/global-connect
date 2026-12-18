// Agent B: ecranul Edit simulat în memorie. Aceeași cale ca aprobarea (readChange + resultOf), fără Store.
import { loadData, q, run } from "./b-common";
import { stripDemo } from "./b-demo";
import { readChange } from "../../../src/server/proposals/change";
import { resultOf } from "../../../src/server/proposals/result";
import type { ActiveData } from "../../../src/shared/activeData";
import type { QueryInput } from "../../../src/shared/query";

const top = (d: ActiveData, input: QueryInput, k = 4) => {
  const a = run(q(input), d);
  return `hidden=${JSON.stringify(a.hidden)} warn=${a.warnings.join(",") || "-"} unknowns[0]=${a.opportunities[0]?.unknowns.map((u) => u.code).join(",")} | ` +
    a.opportunities.slice(0, k).map((o) => `${o.members.map((m) => m.name).join("+")} ${o.score}`).join("; ");
};
const approve = (d: ActiveData, input: Parameters<typeof readChange>[0]) => resultOf(readChange(input, d), d);

(async () => {
  const { data: raw } = await loadData();
  for (const [label, data] of [["Neon v8", raw], ["fără valori demo", stripDemo(raw)]] as const) {
    console.log(`\n===== ${label}`);
    const period = { periodStart: "2027-03-01", periodEnd: "2027-03-31" };
    const base: QueryInput = { anchorType: "project", anchorId: "prj_testul_poligraf", ...period };
    const before = run(q(base), data);
    const first = before.opportunities[0].members[0];
    console.log("Testul Poligraf, martie 2027, înainte:", top(data, base));
    // 1. indisponibilitate pentru nr. 1, în perioadă
    const d1 = approve(data, { action: "add", entity: "unavailability", after: { talentId: first.id, startDate: "2027-03-10", endDate: "2027-03-20", reason: "Turneu" } });
    console.log(`+ indisponibil ${first.name} 10–20 mar.:`, top(d1, base));
    console.log("  aceeași căutare fără perioadă:", top(d1, { anchorType: "project", anchorId: "prj_testul_poligraf" }));
    console.log("  perioadă care nu se suprapune (aprilie):", top(d1, { ...base, periodStart: "2027-04-01", periodEnd: "2027-04-30" }));
    // 2. restricție între nr. 1 și gazda din Team
    const team = [...new Set(data.projectTalents.filter((r) => r.projectId === "prj_testul_poligraf").map((r) => r.talentId))];
    const host = team[0];
    const d2 = approve(data, { action: "add", entity: "restriction", after: { talentAId: first.id < host ? first.id : host, talentBId: first.id < host ? host : first.id, reason: "Conflict public" } });
    console.log(`+ restricție ${first.name} – ${host}:`, top(d2, base));
    // 3. restricție în grup, Talent Anchor
    const g: QueryInput = { anchorType: "talent", anchorId: "tal_alex_velea", resultType: "groups" };
    const gb = run(q(g), data); const partner = gb.opportunities[0].members.find((m) => m.id !== "tal_alex_velea")!;
    console.log("Alex Velea grupuri, înainte:", top(data, g));
    const d3 = approve(data, { action: "add", entity: "restriction", after: { talentAId: "tal_alex_velea" < partner.id ? "tal_alex_velea" : partner.id, talentBId: "tal_alex_velea" < partner.id ? partner.id : "tal_alex_velea", reason: "Conflict public" } });
    console.log(`+ restricție Alex Velea – ${partner.name}:`, top(d3, g));
    // 4. Anchor indisponibil
    const d4 = approve(data, { action: "add", entity: "unavailability", after: { talentId: "tal_alex_velea", startDate: "2027-03-01", endDate: "2027-03-05", reason: null } });
    console.log("+ Alex Velea indisponibil 1–5 mar., căutare cu martie:", top(d4, { ...g, ...period }));
    // 5. facts (lista factuală) nu ține cont de indisponibilitate?
    const f: QueryInput = { anchorType: null, anchorId: null, intent: "facts", resultType: "people", ...period,
      condition: { history: { projectId: "prj_testul_poligraf", scope: "descendants", roles: ["guest"], min: 2 } } } as never;
    const fa = run(q(f), data).facts!.length, fb = run(q(f), approve(data, { action: "add", entity: "unavailability", after: { talentId: "tal_albert_nbn", startDate: "2027-03-01", endDate: "2027-03-31", reason: null } })).facts!.length;
    console.log(`facts Poligraf ≥2 cu perioadă: ${fa} -> după indisponibilitate Albert NBN: ${fb}`);
  }
})();
