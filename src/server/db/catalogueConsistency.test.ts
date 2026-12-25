import { expect, it } from "vitest";
import { isCompilation } from "../../shared/appearance";
import { reviewCredits } from "./catalogueReport";
import { reviewReach } from "./catalogueConsistency";
import { loadDataset } from "./seedFiles";

const data = loadDataset("data/seed");
const date = "2026-12-24";

it("checks each narrowly defined Skill against realized credits in both directions", () => {
  const report = reviewCredits(data, date);
  expect(report.missingSkills).toEqual([]);
  expect(report.unlinkedMentions).toEqual([]);
  // Ramon stores Pavel's lead Role. The producer credit is documented separately.
  expect(report.skillsWithoutCredits).toEqual([{ talentId: "tal_pavel_bartos", skillId: "skl_film_production" }]);
  const gaps = reviewCredits({ ...data, talentSkills: [] }, date).missingSkills;
  expect(new Set(gaps.map(g => g.skillId))).toEqual(new Set([
    "skl_episode_guest", "skl_episode_host", "skl_music_feature_credit", "skl_film_cast",
    "skl_music_video_direction", "skl_film_production", "skl_reality_race",
  ]));
  expect(gaps).toContainEqual(expect.objectContaining({
    talentId: "tal_adrian_elicopter", skillId: "skl_reality_race", projectIds: expect.arrayContaining(["prj_fugiti_de_acasa_s3"]),
  }));
  expect(gaps.filter(g => g.talentId === "tal_adrian_nicolae" && g.skillId === "skl_film_cast"))
    .toEqual([expect.objectContaining({ projectIds: ["prj_klaus_si_barroso", "prj_taximetristi", "prj_teambuilding_2022"] })]);
});

it("flags missing guest and director links even on Projects with other credits", () => {
  const links = [
    { projectId: "prj_afg_ep59", talentId: "tal_radu_bucalae", role: "guest" },
    { projectId: "prj_combinatia", talentId: "tal_david_mogan", role: "director" },
    { projectId: "prj_de_nu_mi_dai_iubirea_ta", talentId: "tal_david_mogan", role: "director" },
  ];
  expect(data.projectTalents).toEqual(expect.arrayContaining(links));
  const projectTalents = data.projectTalents.filter(c => !links.some(l => l.projectId === c.projectId && l.talentId === c.talentId));
  const review = reviewCredits({ ...data, projectTalents }, date);
  expect(review.unlinkedMentions).toEqual(expect.arrayContaining(links.map(({ projectId, talentId }) => ({ projectId, talentId }))));
  expect(review.unlinkedMentions).not.toContainEqual({ projectId: "prj_alina_mario_ai_fost", talentId: "tal_david_mogan" });
});

it("excludes compilations, proposed and future work from Skill and Role evidence", () => {
  const sample = structuredClone(data);
  const projects = sample.projects.filter(p => p.type === "episode" && !isCompilation(p));
  projects[0].status = "proposed";
  projects[1].startDate = "2027-01-01";
  const compilation = sample.projects.find(isCompilation)!;
  sample.talentSkills = [];
  sample.talentRoles = [];
  sample.projectTalents = [projects[0], projects[1], compilation].map(p =>
    ({ talentId: "tal_selly", projectId: p.id, role: "guest" }));
  expect(reviewCredits(sample, date)).toMatchObject({ missingSkills: [], historicalRoles: [] });
});

it("keeps screenplay, production and cast distinct, with one credit per Talent and film", () => {
  const roles = (projectId: string, talentId: string) => data.projectTalents
    .filter(c => c.projectId === projectId && c.talentId === talentId).map(c => c.role);
  expect(roles("prj_mentorii", "tal_dan_frinculescu")).toEqual([]);
  expect(roles("prj_mentorii", "tal_mario_fresh")).toEqual(["featured"]);
  expect(roles("prj_romina_vtm", "tal_costel_biju")).toEqual(["featured"]);
  expect(roles("prj_klaus_si_barroso", "tal_adrian_nicolae")).toEqual(["lead"]);
  expect(roles("prj_vacanta_all_inclusive", "tal_pavel_bartos")).toEqual(["lead"]);
  expect(roles("prj_tati_part_time", "tal_bromania")).toEqual(["producer"]);
  expect(roles("prj_dragoste_la_tara", "tal_bromania")).toEqual(["producer"]);
});

it("flags historical Roles and Reach sources without changing the Dataset", () => {
  const sample = structuredClone(data);
  const review = reviewCredits(sample, date);
  expect(review.historicalRoles).toContainEqual(expect.objectContaining({ talentId: "tal_andra", role: "guest" }));
  expect(review.reach.sharedChannels).toContainEqual({
    channel: "UCU17ccXgoLiV1UR2-gv5X7A", talentIds: ["tal_marcel_botezan", "tal_sebastian_barac"],
  });
  expect(review.reach.truncatedLinks[0].talentId).toBe("tal_mira");
  expect(review.reach.missingChannels).toContain("tal_bogdan_paun");
  expect(sample).toEqual(data);
});

it("compares Reach with the latest dated channel count even if recorded first", () => {
  const t = { ...data.talents[0], reach: 30, source: "reachTrend: YouTube, 2026-01-02 = 42, 2025-01-02 = 30" };
  expect(reviewReach([t]).differentSnapshots).toEqual([{ talentId: t.id, reach: 30, date: "2026-01-02", recorded: 42 }]);
  expect(reviewReach([{ ...t, reach: 42 }]).differentSnapshots).toEqual([]);
});
