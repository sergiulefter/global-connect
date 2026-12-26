import { leaves, type Condition, type HistoryFilter } from "../shared/condition";
import type { DataIndex } from "./indexData";

// A season and its parent show represent one series. The evidence still
// points at the dated Project that carries the Talent's actual Role.
export function seriesOf(key: string, index: DataIndex) {
  const { type } = index.project(key);
  if (type !== "episode" && type !== "video_series") return;
  let series = type === "video_series" ? key : undefined;
  for (const id of index.history.ancestors(key)) {
    if (index.project(id).type === "video_series" && index.history.realized(id)) series = id;
  }
  return series;
}

export function creditCount(keys: string[], h: HistoryFilter, index: DataIndex, id: string) {
  if (h.countBy === "collaborators") {
    const partners = new Set(keys.flatMap(key => [...index.teamOn(key)]));
    partners.delete(id);
    return partners.size;
  }
  return h.types?.includes("video_series") && !h.types.includes("episode")
    ? new Set(keys.map(key => seriesOf(key, index) ?? key)).size : keys.length;
}

function inScope(key: string, h: HistoryFilter, index: DataIndex) {
  if (!h.projectId) return true;
  if (key === h.projectId) return h.scope !== "descendants";
  return h.scope !== "self" && index.history.ancestors(key).has(h.projectId);
}

export function historyEnd(key: string, index: DataIndex) {
  const p = index.project(key);
  const end = p.endDate ?? (p.status === "active" ? index.today : p.startDate);
  return end < index.today ? end : index.today;
}

/** Campaign coverage and individual credits must use the same Project window. */
export function inWindow(key: string, h: HistoryFilter, index: DataIndex) {
  const p = index.project(key);
  if (!inScope(key, h, index) || !index.history.realized(key)) return false;
  if (h.status && p.status !== h.status) return false;
  if (h.brandId && p.brandId !== h.brandId) return false;
  if (h.from && h.from > historyEnd(key, index)) return false;
  return !h.to || p.startDate <= h.to;
}

/** A missing campaign catalogue cannot support either side of an absence test. */
export function missingCampaignHistory(condition: Condition, index: DataIndex) {
  return leaves(condition).some((leaf) => {
    if (!("history" in leaf)) return false;
    const h = leaf.history;
    if (!(h.brandId || h.types?.includes("brand_campaign"))) return false;
    return !index.campaignIds.some((id) => inWindow(id, h, index));
  });
}

export function credits(id: string, h: HistoryFilter, index: DataIndex) {
  const { history } = index;
  const keys = [...index.projectsOf(id)].filter((key) => {
    const p = index.project(key);
    if (!inWindow(key, h, index)) return false;
    // A series roster or montage can answer "who was credited?", never "with whom?".
    if (h.withTalentId && (!index.teamOn(key).has(id) || !index.teamOn(key).has(h.withTalentId))) return false;
    if (h.link === "direct" && (!index.teamOn(key).has(id) || index.teamOn(key).size < 2)) return false;
    if (h.types) {
      if (history.compilation(key)) return false;
      if (!h.types.includes(p.type) &&
          !(p.type === "episode" && h.types.includes("video_series") && seriesOf(key, index))) return false;
    }
    if (h.roles && !h.roles.includes(index.creditRole(key, id)!)) return false;
    if (h.withTalentId) {
      const role = index.creditRole(key, h.withTalentId);
      if (id === h.withTalentId || !role || (h.withRoles && !h.withRoles.includes(role))) return false;
    }
    if (h.link && history.lineup(key) !== (h.link === "lineup")) return false;
    return true;
  });
  // An archive entry establishes presence even without an identified episode.
  // Never let it inflate a count when searching across a series.
  const count = (h.min ?? 1) > 1 || (h.max ?? 0) > 0;
  if (h.countBy || !count || h.scope === "self" || (h.types && !h.types.includes("episode"))) return keys;
  return keys.filter((key) => {
    if (history.compilation(key)) return key === h.projectId;
    if (history.appearanceOnly(key, index.creditRole(key, id)!)) return false;
    // The host can also be listed on the series as a regular team member.
    return index.project(key).type !== "video_series" ||
      !keys.some((other) => history.ancestors(other).has(key) && index.project(other).type === "episode");
  });
}
