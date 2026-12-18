import { loadData } from "./b-common";
(async () => {
  const { data, dataVersion } = await loadData();
  const c = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, (v as unknown[]).length]));
  console.log(dataVersion, c);
  console.log("fees", data.talents.filter((t) => t.fee !== null).length, "reach", data.talents.filter((t) => t.reach !== null).length,
    "external", data.talents.filter((t) => t.isExternal).length);
  console.log("budgets", data.projects.filter((p) => p.budget !== null).map((p) => `${p.id}:${p.budget}:${p.status}`).join(" "));
  console.log("proposed", data.projects.filter((p) => p.status === "proposed").map((p) => `${p.id} ${p.title} ${p.type} ${p.startDate}`));
  console.log("campaigns", data.projects.filter((p) => p.type === "brand_campaign").map((p) => p.id).join(" "));
  console.log("openRoles projects", [...new Set(data.projectRoles.map((r) => r.projectId))].join(" "));
  console.log("unav", JSON.stringify(data.unavailability));
  console.log("exc", JSON.stringify(data.exclusivities));
  console.log("restr", JSON.stringify(data.restrictions));
  console.log("sample talent", JSON.stringify(data.talents[0]));
  console.log("sources demo", data.talents.filter((t) => /demo/i.test(t.source)).length, data.talents.find((t) => t.fee !== null && 1)?.source);
  const segPerTalent = data.talents.map((t) => data.talentAudiences.filter((a) => a.talentId === t.id).length);
  const genPerTalent = data.talents.map((t) => data.talentGenres.filter((a) => a.talentId === t.id).length);
  const skPerTalent = data.talents.map((t) => data.talentSkills.filter((a) => a.talentId === t.id).length);
  const hist = (a: number[]) => a.reduce((m, x) => (m[x] = (m[x] ?? 0) + 1, m), {} as Record<number, number>);
  console.log("segments/talent", hist(segPerTalent), "genres/talent", hist(genPerTalent), "skills/talent", hist(skPerTalent));
  console.log("platforms/talent", hist(data.talents.map((t) => data.talentPlatforms.filter((a) => a.talentId === t.id).length)));
  console.log("roles/talent", hist(data.talents.map((t) => data.talentRoles.filter((a) => a.talentId === t.id).length)));
  console.log("types", hist(data.talents.map((t) => t.type as unknown as number)));
})();
