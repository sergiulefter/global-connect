import competitions from "../../engine/adventureReality.json";
import type { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import { realitySkill } from "../../shared/condition";
import { filmCastRoles, type Role } from "../../shared/enums";
import type { Project } from "../../shared/records";

// Compare only narrow Skills with a well-defined credit equivalent. A
// missing counterpart needs review, including when a second Role cannot
// be represented on a Project that already has a credit for this Talent.
const rules: Record<string, (p: Project, role: Role) => boolean> = {
  skl_episode_guest: (p, r) => p.type === "episode" && r === "guest",
  skl_episode_host: (p, r) => p.type === "episode" && (r === "host" || r === "co_host"),
  skl_music_feature_credit: (p, r) => (p.type === "song" || p.type === "music_video") && r === "featured",
  skl_music_video_direction: (p, r) => p.type === "music_video" && r === "director",
  skl_film_cast: (p, r) => p.type === "film" && filmCastRoles.includes(r),
  skl_film_production: (p, r) => p.type === "film" && r === "producer",
  [realitySkill]: (p, r) => p.type === "video_series" && r === "lead" &&
    p.source.split(";").some(s => competitions.includes(s.trim())),
};

// A name in a guest list or direction note is a review lead only. Do not
// turn generic mentions, single names or songwriting into appearances.
const words = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function reviewMentions(data: ActiveData, history: ReturnType<typeof projectHistory>) {
  const names = data.talents.map(t => ({ talentId: t.id, name: words(t.name) })).filter(t => t.name.includes(" "));
  // A series summary may describe guests who only have episode credits.
  const links = new Set<string>();
  for (const { projectId, talentId } of data.projectTalents) {
    links.add(projectId + "/" + talentId);
    if (!history.realized(projectId) || history.compilation(projectId)) continue;
    for (const parent of history.ancestors(projectId)) links.add(parent + "/" + talentId);
  }
  const result = [];
  for (const p of data.projects) {
    if (!p.description || !history.realized(p.id) || history.compilation(p.id)) continue;
    const clauses = p.description.split(/[.;!?]/).map(words).filter(s =>
      /\b(?:invitati?|invitata|invitate|guests?|regie|regizata?|directed by)\b/.test(s));
    for (const { talentId, name } of names) {
      if (links.has(p.id + "/" + talentId)) continue;
      if (clauses.some(s => (" " + s + " ").includes(" " + name + " "))) {
        result.push({ projectId: p.id, talentId });
      }
    }
  }
  return result;
}

export function reviewProfiles(data: ActiveData, history: ReturnType<typeof projectHistory>) {
  const projects = new Map(data.projects.map(p => [p.id, p]));
  const credits = data.projectTalents.filter(c => history.realized(c.projectId) && !history.compilation(c.projectId));
  const missingSkills: { talentId: string; skillId: string; projectIds: string[] }[] = [];
  const skillsWithoutCredits: { talentId: string; skillId: string }[] = [];
  for (const [skillId, supports] of Object.entries(rules)) {
    if (!data.skills.some(s => s.id === skillId)) continue;
    const tagged = new Set(data.talentSkills.filter(s => s.skillId === skillId).map(s => s.talentId));
    const evidence = new Map<string, string[]>();
    for (const { talentId, projectId, role } of credits) {
      if (!supports(projects.get(projectId)!, role)) continue;
      const ids = evidence.get(talentId) ?? [];
      ids.push(projectId);
      evidence.set(talentId, ids);
    }
    for (const [talentId, ids] of evidence) {
      if (!tagged.has(talentId)) missingSkills.push({ talentId, skillId, projectIds: ids.sort() });
    }
    for (const talentId of tagged) {
      if (!evidence.has(talentId)) skillsWithoutCredits.push({ talentId, skillId });
    }
  }

  const historicalRoles = new Map<string, { talentId: string; role: Role; projectIds: string[] }>();
  const eligible = new Set(data.talentRoles.map(t => [t.talentId, t.role].join("/")));
  for (const { talentId, role, projectId } of credits) {
    const key = [talentId, role].join("/");
    if (eligible.has(key)) continue;
    const row = historicalRoles.get(key);
    if (row) row.projectIds.push(projectId);
    else historicalRoles.set(key, { talentId, role, projectIds: [projectId] });
  }
  return {
    missingSkills, skillsWithoutCredits, historicalRoles: [...historicalRoles.values()],
    unlinkedMentions: reviewMentions(data, history),
  };
}

export function reviewReach(talents: ActiveData["talents"]) {
  const channels = new Map<string, string[]>();
  const differentSnapshots = [];
  const truncatedLinks = [];
  const missingChannels = [];
  for (const { id, source, reach } of talents) {
    if (reach === null) continue;
    const trend = source.split(";").find(s => s.trim().startsWith("reachTrend:"));
    const channel = trend?.match(/\((UC[\w-]{22})\)/)?.[1] ??
      source.match(/youtube\.com\/channel\/(UC[\w-]{22})(?![\w-])/i)?.[1];
    if (channel) channels.set(channel, [...(channels.get(channel) ?? []), id]);
    else if (!/youtube\.com\/@[^\s;]+/i.test(source)) missingChannels.push(id);
    const links = source.split(";").map(s => s.trim()).filter(s => /^https?:\/\/\S+(?:\.\.\.|…)\/?$/.test(s));
    if (links.length) truncatedLinks.push({ talentId: id, links });
    const samples = [...(trend ?? "").matchAll(/(\d{4}-\d{2}-\d{2})\s*=\s*(\d+)\b/g)];
    const latest = samples.sort((a, b) => b[1].localeCompare(a[1]))[0];
    if (latest && Number(latest[2]) !== reach) {
      differentSnapshots.push({ talentId: id, reach, date: latest[1], recorded: Number(latest[2]) });
    }
  }
  const sharedChannels = [...channels].filter(([, ids]) => ids.length > 1)
    .map(([channel, talentIds]) => ({ channel, talentIds: talentIds.sort() }));
  return { differentSnapshots, sharedChannels, truncatedLinks, missingChannels };
}
