// D: ce schimbă golirea valorilor demo în rezultatele Engine-ului. Rulează aceleași Query-uri pe Neon (v8)
// și pe o copie în memorie fără: fee, budget, unavailability, exclusivities, branduri+campanii, proiecte proposed.
// Rulare: npx tsx pregatire/explorare/tools/d-effect.ts neon.json
import { readFileSync } from "node:fs";
import { runEngine } from "../../../src/engine/engine";
import { parseQuery } from "../../../src/shared/query";
import type { ActiveData } from "../../../src/shared/activeData";

const full: ActiveData = JSON.parse(readFileSync(process.argv[2], "utf8")).data;
const stripped: ActiveData = JSON.parse(JSON.stringify(full));
stripped.talents.forEach((t) => (t.fee = null));
stripped.projects.forEach((p) => (p.budget = null));
stripped.unavailability = []; stripped.exclusivities = [];
const drop = new Set(stripped.projects.filter((p) => p.type === "brand_campaign" || p.status === "proposed").map((p) => p.id));
stripped.projects = stripped.projects.filter((p) => !drop.has(p.id));
for (const k of ["projectTalents", "projectGenres", "projectAudiences", "projectPlatforms", "projectSkills", "projectRoles"] as const)
  (stripped[k] as { projectId: string }[]) = (stripped[k] as { projectId: string }[]).filter((r) => !drop.has(r.projectId));
stripped.brands = []; stripped.brandAudiences = []; stripped.brandCategories = [];

const cases: [string, Record<string, unknown>][] = [
  ["Proiecte potrivite pentru Smiley (resultType projects)", { anchorType: "talent", anchorId: "tal_smiley", resultType: "projects" }],
  ["Proiecte potrivite pentru Delia (resultType projects)", { anchorType: "talent", anchorId: "tal_delia", resultType: "projects" }],
  ["Brand Brizzo Fizz, people", { anchorType: "brand", anchorId: "brd_brizzo_fizz", resultType: "people" }],
  ["Demo pas 1: invitat A fost o Glumă, ian. 2027", { anchorType: "project", anchorId: "prj_a_fost_o_gluma", resultType: "people", roles: ["guest"], periodStart: "2027-01-01", periodEnd: "2027-01-31" }],
  ["Campanie (projectType brand_campaign), people", { resultType: "people", projectType: "brand_campaign" }],
  ["Campanie, groups 3", { resultType: "groups", groupSize: 3, projectType: "brand_campaign" }],
  ["INNA + piesă (anchor talent)", { anchorType: "talent", anchorId: "tal_inna", resultType: "people", projectType: "song" }],
  ["Testul Poligraf invitat", { anchorType: "project", anchorId: "prj_testul_poligraf", resultType: "people", roles: ["guest"] }],
  ["BigBro Podcast invitat", { anchorType: "project", anchorId: "prj_bigbro_podcast", resultType: "people", roles: ["guest"] }],
  ["Grup 3 comedie serial", { resultType: "groups", groupSize: 3, projectType: "video_series", genreIds: ["gen_comedy"] }],
  ["Anchor MIRA, people, perioadă feb 2027", { anchorType: "talent", anchorId: "tal_mira", resultType: "people", periodStart: "2027-02-01", periodEnd: "2027-02-28" }],
];
const show = (data: ActiveData, q: Record<string, unknown>) => {
  try { return show0(data, q); } catch (e) { return { thrown: String(e).slice(0, 120) }; }
};
const show0 = (data: ActiveData, q: Record<string, unknown>) => {
  const p = parseQuery(q); if (!p.success) return { err: p.issues.join(";") };
  const r = runEngine(p.query, data, "2026-12-18");
  const name = (id: string) => data.talents.find((t) => t.id === id)?.name ?? id;
  const top = r.opportunities.slice(0, 6);
  if (q.resultType === "projects") return { n: r.opportunities.length, top: top.map((o) => `${o.project?.title} ${o.score}`) };
  return { n: r.opportunities.length, hidden: r.hidden, top: top.map((o) => `${o.members.map((m) => name(m.id)).join("+")} ${o.score}${o.risks.length ? " [" + o.risks.map((x) => x.code).join(",") + "]" : ""}${o.unknowns.length ? " ?" + o.unknowns.map((x) => x.code).join(",") : ""}`), warnings: r.warnings };
};
for (const [label, q] of cases) {
  console.log("\n=== " + label);
  console.log("NEON    ", JSON.stringify(show(full, q)));
  console.log("FĂRĂ DEMO", JSON.stringify(show(stripped, q)));
}
