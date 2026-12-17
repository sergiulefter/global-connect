import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSeedFiles } from "../server/db/seedFiles";
import type { ActiveData } from "../shared/activeData";
import { fillQueryDefaults, type AnchorType, type Goal } from "../shared/query";
import { projectHistory } from "./history";
import { runEngine } from "./engine";

// How useful the ranking is on the real Dataset, as numbers to run again
// after every change of a rule or of the Dataset:
//
//     npx vitest run src/engine/quality
//
// Separation: does the list tell people apart, or is the order left to the
// id? Backtest: with a real collaboration hidden, how high does the Engine
// put the real partner? The backtest is a proxy, not a target. Most hidden
// partners had worked with the Anchor before, and the Engine ranks a new
// contact above a repeated one on purpose, so a rule that only lifts
// "repeat" is not a better rule.

const TODAY = "2026-12-12";
const SINCE = "2025-01-01";
const seed = readSeedFiles(join(process.cwd(), "data", "seed"));
const history = projectHistory(seed.projects, TODAY);

type Row = { id: string; score: number; reach: number };
/** The whole ranked list for an Anchor, with the defaults of query-spec.md. */
function ranking(anchorType: AnchorType, anchorId: string, data: ActiveData, goal?: Goal, profile: "auto" | "baseline" = "auto"): Row[] {
  const query = fillQueryDefaults({ anchorType, anchorId, profile });
  const all = { ...query, goal: goal ?? query.goal, limit: data.talents.length };
  return runEngine(all, data, TODAY).opportunities.map((o) => ({ id: o.id, score: o.score, reach: o.members[0].reach ?? 0 }));
}
const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
/** Only the id separates two rows with the same score and the same Reach. */
const level = (a: Row, b: Row) => a.score === b.score && a.reach === b.reach;

/** Over the Anchors of one kind that have at least 10 Candidates. */
function separation(anchorType: AnchorType, ids: string[]) {
  const lists = ids.map((id) => ranking(anchorType, id, seed).slice(0, 10)).filter((top) => top.length === 10);
  return {
    anchors: lists.length,
    /** Share of lists whose first five cards show the same score. */
    topFiveSameScore: mean(lists.map((top) => (top.slice(0, 5).every((r) => r.score === top[0].score) ? 1 : 0))),
    /** Places 2 to 10 whose order against the card above is decided by the id alone. */
    placesDecidedById: mean(lists.map((top) => top.slice(1).filter((r, i) => level(r, top[i])).length)),
    distinctScores: mean(lists.map((top) => new Set(top.map((r) => r.score)).size)),
    gapFirstToTenth: median(lists.map((top) => top[0].score - top[9].score)),
  };
}

/** The chance that `id` is in the first 10, with rows on the same level in any order. */
function inTopTen(rows: Row[], id: string): number {
  const me = rows.find((r) => r.id === id);
  if (me === undefined) return 0;
  const above = rows.filter((r) => r.score > me.score || (r.score === me.score && r.reach > me.reach)).length;
  const same = rows.filter((r) => level(r, me)).length;
  return above >= 10 ? 0 : above + same <= 10 ? 1 : (10 - above) / same;
}
const on = (data: ActiveData, projectId: string) => data.projectTalents.filter((l) => l.projectId === projectId && history.directCredit(l)).map((l) => l.talentId);
const dateOf = (projectId: string) => seed.projects.find((p) => p.id === projectId)?.startDate ?? "";
const without = (projectId: string): ActiveData =>({ ...seed, projectTalents: seed.projectTalents.filter((l) => l.projectId !== projectId) });

/**
 * Talent Anchor. For each recent Project with 2 to 5 Talents: its credits are
 * hidden, each Talent is the Anchor in turn, and the others should rank high.
 */
function backtestTalent(goal?: Goal) {
  const all: number[] = [], firstTime: number[] = [], repeat: number[] = [], chance: number[] = [];
  for (const project of seed.projects.filter((p) => history.direct(p.id) && p.startDate >= SINCE && on(seed, p.id).length >= 2 && on(seed, p.id).length <= 5)) {
    const hidden = without(project.id);
    const people = on(seed, project.id);
    for (const anchor of people) {
      const rows = ranking("talent", anchor, hidden, goal);
      for (const partner of people.filter((id) => id !== anchor)) {
        const hit = inTopTen(rows, partner);
        // On an earlier Project together: a pair before the hidden Project was made. A
        // Project they share only later does not make them a repeat, though the Engine
        // still sees it: the method hides one Project, not everything after it.
        const known = hidden.projectTalents.some(
          (l) => l.talentId === partner && history.directCredit(l) && dateOf(l.projectId) < project.startDate && on(hidden, l.projectId).includes(anchor),
        );
        all.push(hit);
        (known ? repeat : firstTime).push(hit);
        chance.push(Math.min(1, 10 / rows.length));
      }
    }
  }
  return { pairs: all.length, inTopTen: mean(all), byChance: mean(chance), firstTime: mean(firstTime), firstTimePairs: firstTime.length, repeat: mean(repeat) };
}

/** A random ordering of the same Candidates cannot select an excluded guest. */
function randomGuestInTopTen(rows: Row[], guest: string): number {
  return rows.some((row) => row.id === guest) ? Math.min(1, 10 / rows.length) : 0;
}

/** Project Anchor, the demo question: one recent episode is hidden and its guests should rank high for the series. */
function backtestSeries(profile: "auto" | "baseline" = "auto") {
  const hits: number[] = [], chance: number[] = [];
  for (const episode of seed.projects.filter((p) => history.direct(p.id) && p.type === "episode" && p.parentId !== null && p.startDate >= SINCE)) {
    const team = on(seed, episode.parentId!);
    const rows = ranking("project", episode.parentId!, without(episode.id), undefined, profile);
    for (const guest of on(seed, episode.id).filter((id) => !team.includes(id))) {
      hits.push(inTopTen(rows, guest));
      // Another episode can still exclude this guest when Returning Guests is off.
      chance.push(randomGuestInTopTen(rows, guest));
    }
  }
  return { guests: hits.length, inTopTen: mean(hits), byChance: mean(chance) };
}

const SEPARATION = {
  talent: separation("talent", seed.talents.map((t) => t.id)),
  project: separation("project", [...new Set(seed.projectRoles.map((r) => r.projectId))]),
  brand: separation("brand", seed.brands.map((b) => b.id)),
  genre: separation("genre", seed.genres.map((g) => g.id)),
  segment: separation("segment", seed.audienceSegments.map((s) => s.id)),
};
const TALENT = { balanced: backtestTalent(), similar_audience: backtestTalent("similar_audience"), new_audience: backtestTalent("new_audience") };
const SERIES = backtestSeries();
const BASELINE = backtestSeries("baseline");

const percent = (x: number) => `${Math.round(100 * x)}%`;
const one = (x: number) => x.toFixed(1);

describe("quality of the ranking on the real Dataset", () => {
  it("prints the measures", () => {
    const lines = Object.entries(SEPARATION).map(
      ([kind, s]) =>
        `  ${kind.padEnd(8)} ${String(s.anchors).padStart(2)} Anchors | first five with the same score ${percent(s.topFiveSameScore).padStart(4)} | ` +
        `places in the top 10 decided by id ${one(s.placesDecidedById)} of 9 | distinct scores ${one(s.distinctScores)} | gap 1st to 10th ${s.gapFirstToTenth}`,
    );
    const goals = Object.entries(TALENT).map(
      ([goal, t]) =>
        `  talent, ${goal.padEnd(16)} partner in the top 10: ${percent(t.inTopTen).padStart(3)} of ${t.pairs} pairs (by chance ${percent(t.byChance)}) | ` +
        `first-time ${percent(t.firstTime)} of ${t.firstTimePairs} | repeat ${percent(t.repeat)}`,
    );
    const series = `  series                   guest in the top 10: ${percent(SERIES.inTopTen)} of ${SERIES.guests} guests (baseline ${percent(BASELINE.inTopTen)}, by chance ${percent(SERIES.byChance)})`;
    console.log(["Separation (default Query, people):", ...lines, "Backtest:", ...goals, series].join("\n"));
  });

  // The base of 2026-12-12, after step 6 took Reach before the id: talent 0.5,
  // project 0.0, brand 0.3, genre 0.8, segment 2.0 places of 9. Before it:
  // 6.0, 3.6, 7.2, 9.0, 8.0. The limits leave room for a Dataset change.
  it.each([
    ["talent", 1.5],
    ["project", 1],
    ["brand", 1.5],
    ["genre", 2],
    ["segment", 3],
  ] as const)("with a %s Anchor the id decides at most %d of the 9 places below the first", (kind, limit) => {
    expect(SEPARATION[kind].anchors).toBeGreaterThan(0);
    expect(SEPARATION[kind].placesDecidedById).toBeLessThanOrEqual(limit);
  });

  // Base: 21% of 42 first-time pairs against 17% by chance; 29% of 17 guests against 17%.
  it("a partner the Anchor has not worked with before is found more often than by chance", () => {
    expect(TALENT.balanced.pairs).toBeGreaterThan(100);
    expect(TALENT.balanced.firstTime).toBeGreaterThan(TALENT.balanced.byChance);
  });

  it("draws random guests from the same Candidate list as the ranking", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ id: `tal_${i}`, score: 50, reach: 0 }));
    expect(randomGuestInTopTen(rows, "tal_excluded")).toBe(0);
    expect(randomGuestInTopTen(rows, "tal_19")).toBe(0.5);
    expect(randomGuestInTopTen(rows.slice(0, 5), "tal_0")).toBe(1);
  });

  it("the real guests of a series are found more often than by chance", () => {
    expect(SERIES.guests).toBeGreaterThan(10);
    expect(SERIES.inTopTen).toBeGreaterThan(SERIES.byChance);
  });
});
