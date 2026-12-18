// Agent E: apelează POST /api/opportunities (doar citește) cu Query-urile din out-sectiunea6 și arată ce primește interfața.
// Rulare: node pregatire/explorare/tools/e-api.mjs [url] > pregatire/explorare/tools/e-out-api.txt
const base = process.argv[2] ?? "http://localhost:3000";
const cases = {
  "S1 factual (Poligraf ≥2 ca invitat)": { intent: "facts", condition: { history: { projectId: "prj_testul_poligraf", scope: "descendants", roles: ["guest"], min: 2 } }, resultType: "people" },
  "S2 factual Smiley+Connect-R (greșit, 28 Talente)": { intent: "facts", condition: { and: [{ history: { withTalentId: "tal_smiley" } }, { history: { withTalentId: "tal_connect_r" } }] }, resultType: "people" },
  "S3 clasat, Project Anchor (Minte-mă frumos, invitați)": { anchorType: "project", anchorId: "prj_minte_ma_frumos_selly", roles: ["guest"] },
  "S4 clasat, Talent Anchor (INNA, piesă, nu a mai lucrat)": { anchorType: "talent", anchorId: "tal_inna", collaboration: "never_worked", projectType: "song" },
  "S5 oameni fără Anchor (3 persoane comedie)": { resultType: "people", genreIds: ["gen_comedy"], platforms: ["youtube"], projectType: "video_series", limit: 3 },
  "S6 grupuri de 3 (comedie)": { groupSize: 3, genreIds: ["gen_comedy"], platforms: ["youtube"], projectType: "video_series", limit: 3 },
  "S7 campanie (fără Anchor)": { projectType: "brand_campaign" },
  "S8 idee, nume fixe (Delia + The Motans, videoclip)": { anchorType: "talent", anchorId: "tal_delia", additionalTalentIds: ["tal_the_motans"], resultType: "ideas", projectType: "music_video" },
  "S9 Projects pentru un Talent (Delia)": { anchorType: "talent", anchorId: "tal_delia", resultType: "projects" },
  "S10 project facts (piese Delia)": { resultType: "projects", goal: "balanced", intent: "facts", projectFacts: { talentId: "tal_delia", kind: "songs" } },
  "S11 project facts, relație (Smiley + Connect-R)": { intent: "facts", projectFacts: { talentId: "tal_smiley", withTalentId: "tal_connect_r", kind: "relationship" } },
  "S12 pauză (criteriu neverificabil)": { unverified: ["bugetul de 50.000 euro"] },
  "S13 clasat, Talent Anchor + Mod Explore gol": { anchorType: "talent", anchorId: "tal_delia" },
};
const only = process.argv[3];
for (const [name, query] of Object.entries(cases)) {
  if (only && !name.startsWith(only)) continue;
  const t0 = Date.now();
  const res = await fetch(base + "/api/opportunities", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
  const ms = Date.now() - t0;
  const body = await res.json();
  const bytes = JSON.stringify(body).length;
  console.log(`\n=== ${name} :: HTTP ${res.status} :: ${ms} ms :: ${bytes} bytes`);
  if (!res.ok) { console.log(JSON.stringify(body)); continue; }
  const keys = Object.keys(body);
  console.log("chei Answer:", keys.join(", "));
  console.log("anchor:", JSON.stringify(body.anchor), "| total:", body.total, "| opportunities:", body.opportunities?.length, "| facts:", body.facts?.length, "| projectFacts:", body.projectFacts ? `credits ${body.projectFacts.credits.length}, via ${body.projectFacts.via ? 1 : 0}, lineups ${body.projectFacts.lineups.length}, archive ${body.projectFacts.archive.length}` : null);
  console.log("warnings:", JSON.stringify(body.warnings), "| hidden:", JSON.stringify(body.hidden), "| ideaFormats:", body.ideaFormats?.length ?? null, "| capacity:", body.capacity?.kind ?? null, "| positionIssue:", body.positionIssue ? body.positionIssue.reason : null);
  const o = body.opportunities ?? [];
  for (const x of o.slice(0, 4)) {
    const reasons = x.reasons.filter((r) => r.applicable).map((r) => `${r.component}:${r.points}/${r.maxPoints}`).join(" ");
    console.log(` #${x.id.slice(0, 40)} members=${x.members.map((m) => m.name).join("+")} project=${x.project?.title ?? "-"} score=${x.score} fits=${(x.fitsRoles ?? []).join(",")} risks=${x.risks.map((r) => r.code).join(",")} unknowns=${x.unknowns.map((r) => r.code).join(",")} paths=${x.connectionPaths.length} fee=${x.members.map((m) => m.fee ?? "?").join("/")} reach=${x.members.map((m) => m.reach ?? "?").join("/")}`);
    console.log(`    reasons: ${reasons}`);
  }
  if (body.facts?.[0]) { const f = body.facts[0]; console.log(" fact[0]:", f.talentId, "credits", f.credits.length, "skills", f.skillIds.length, "segments", f.audienceSegmentIds.length); }
  const ties = o.length && o[0].score !== undefined ? o.filter((x) => x.score === o[0].score).length : 0;
  if (o.length) console.log(" egalități pe locul 1:", ties, "din", o.length);
}
