// Agent E: câte carduri au riscuri / necunoscute / egalitate, pe Query-urile tipice (read-only, /api/opportunities).
const base = "http://localhost:3000";
const qs = {
  "Minte-mă frumos (invitați)": { anchorType: "project", anchorId: "prj_minte_ma_frumos_selly", roles: ["guest"] },
  "INNA piesă never_worked": { anchorType: "talent", anchorId: "tal_inna", collaboration: "never_worked", projectType: "song" },
  "3 persoane comedie": { resultType: "people", genreIds: ["gen_comedy"], platforms: ["youtube"], projectType: "video_series", limit: 3 },
  "grupuri 3 comedie": { groupSize: 3, genreIds: ["gen_comedy"], platforms: ["youtube"], projectType: "video_series", limit: 3 },
  "campanie": { projectType: "brand_campaign" },
  "Delia proiecte": { anchorType: "talent", anchorId: "tal_delia", resultType: "projects" },
  "Delia (persoane)": { anchorType: "talent", anchorId: "tal_delia" },
  "Selly (persoane)": { anchorType: "talent", anchorId: "tal_selly" },
  "Smiley (persoane)": { anchorType: "talent", anchorId: "tal_smiley" },
  "NIBIRU (persoane)": { anchorType: "project", anchorId: "prj_nibiru" },
};
let tot = 0, risk = 0, unk = 0, reach = 0, fee = 0, first = 0, firstEqual = 0, rowsAdv = 0;
for (const [n, query] of Object.entries(qs)) {
  const b = await (await fetch(base + "/api/opportunities", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) })).json();
  const o = b.opportunities ?? [];
  const r = o.filter((x) => x.risks.length).length, u = o.filter((x) => x.unknowns.length).length, rg = o.filter((x) => x.risks.some((k) => k.code === "reach_gap")).length;
  const fu = o.filter((x) => x.members.every((m) => m.fee == null)).length;
  const eq = o.length > 1 && o[0].reasons.every((rs, i) => rs.points === o[1].reasons[i].points);
  console.log(n.padEnd(30), "carduri", o.length, "| cu risc", r, "| reach_gap", rg, "| cu necunoscute", u, "| fără niciun onorariu", fu, "| locul1 egal cu 2 pe fiecare parte:", eq);
  tot += o.length; risk += r; unk += u; reach += rg; fee += fu; first++; firstEqual += eq ? 1 : 0;
}
console.log("TOTAL carduri", tot, "risc", risk, "necunoscute", unk, "reach_gap", reach, "fără onorariu", fee, "| locul 1 egal cu locul 2 pe toate părțile:", firstEqual, "/", first);
