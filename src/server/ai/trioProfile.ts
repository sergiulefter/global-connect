import { deepStrictEqual, ok } from "node:assert";
import { runEngine } from "../../engine/engine";
import { HALF, type Fraction } from "../../engine/fraction";
import { indexData } from "../../engine/indexData";
import { pairTable, type PairScore } from "../../engine/pairs";
import { weights } from "../../engine/profiles";
import { groupPoints } from "../../engine/scoreGroup";
import { buildTarget } from "../../engine/target";
import { testData } from "../../engine/testData";
import { fillQueryDefaults } from "../../shared/query";
import type { Profile } from "../../shared/condition";

// Offline fixture only. Four out of five candidates have no recorded work.
// Repeated reaches deliberately exercise ties at the cut.
export function population(n: number) {
  const id = (i: number) => "tal_fixture_" + String(i).padStart(4, "0");
  const data = testData({
    talents: Array.from({ length: n }, (_, i) => ({
      id: id(i), reach: i % 4 === 3 ? null : (i % 5) * 100, isExternal: i % 7 === 0,
      genres: i % 4 === 3 ? [] : ["g" + i % 3, "g" + (3 + i % 5)],
      segments: i % 4 === 3 ? [] : ["s" + i % 4, "s" + (4 + i % 7), "s8"],
      platforms: i % 4 === 3 ? [] : [i % 2 ? "youtube" : "tiktok"],
    })),
    projects: Array.from({ length: Math.floor(n / 10) }, (_, i) => ({
      id: "prj_fixture_" + i, type: "song", talents: [[id(10 * i), "lead"], [id(10 * i + 5), "featured"]],
    })),
  });
  data.talents.forEach((t, i) => { t.name = "Artist " + String(i).padStart(4, "0"); });
  return data;
}

function higher(a: Fraction | null, b: Fraction | null) {
  const x = a ?? HALF, y = b ?? HALF;
  return x.n * y.d >= y.n * x.d ? x : y;
}

// This artificial edge is only for the bound. Each component dominates
// every possible forward edge, even if the maxima cannot occur together.
function envelope(a: PairScore, b: PairScore): PairScore {
  return { ...a, connection: higher(a.connection, b.connection), audience: higher(a.audience, b.audience),
    experience: higher(a.experience, b.experience), platform: higher(a.platform, b.platform),
    genre: higher(a.genre, b.genre), home: higher(a.home, b.home) };
}

type Entry = { score: number; reach: number; id: string; members: string[] };
const order = (a: Entry, b: Entry) => b.score - a.score || b.reach - a.reach || (a.id < b.id ? -1 : Number(a.id > b.id));

// Unlike rankGroups this oracle walks integer triples directly. No eligibility
// shortcuts, no production heap/comparator. All fixture triples are eligible.
export function profileTrios(n: number, profile: Profile = "auto") {
  const data = population(n);
  const date = "2026-12-21";
  const q = fillQueryDefaults({ resultType: "groups", groupSize: 3, projectType: "song", profile });
  const start = performance.now();
  const actual = runEngine(q, data, date).opportunities;
  const engineMs = Math.round(performance.now() - start);
  const index = indexData(data, date);
  const ids = index.talentIds;
  const reach = ids.map(id => index.talent(id).reach ?? 0);
  const table = pairTable(buildTarget(q, index), q, index);
  const points = weights(q.profile, q.projectType);
  const score = (a: PairScore, b: PairScore, c: PairScore) =>
    groupPoints([a, b, c], points).reduce((sum, value) => sum + value, 0);
  const edges = ids.map((a, i) => ids.slice(i + 1).map(b => table(a, b)));
  const maxima = edges.map(row => row.length ? row.reduce(envelope) : undefined);
  const setupMs = Math.round(performance.now() - start) - engineMs;
  const scan = (bounded: boolean) => {
    const begin = performance.now();
    const best: Entry[] = [];
    let scored = 0, skipped = 0;
    const frequencies = new Uint32Array(101);
    for (let i = 0; i < n - 2; i++) for (let j = i + 1; j < n - 1; j++) {
      const first = edges[i][j - i - 1];
      const ceiling = score(first, maxima[i]!, maxima[j]!);
      // A score tie still has to compete on Reach and ID.
      if (bounded && best.length === q.limit && ceiling < best[q.limit - 1].score) {
        skipped += n - j - 1;
        continue;
      }
      for (let k = j + 1; k < n; k++) {
        const value = score(first, edges[i][k - i - 1], edges[j][k - j - 1]);
        if (value > ceiling) throw Error("Trio exceeded its score bound");
        frequencies[value]++;
        scored++;
        const last = best[q.limit - 1];
        if (last && value < last.score) continue;
        const total = reach[i] + reach[j] + reach[k];
        if (last && value === last.score && total < last.reach) continue;
        const members = [ids[i], ids[j], ids[k]];
        const item = { score: value, reach: total, id: members.join("+"), members };
        if (last && order(item, last) >= 0) continue;
        best.push(item);
        best.sort(order);
        if (last) best.pop();
      }
    }
    const cut = best.at(-1)!;
    return { best, scored, skipped, atCut: frequencies[cut.score], ms: Math.round(performance.now() - begin) };
  };
  const full = scan(false);
  const bounded = scan(true);
  ok(full.scored === n * (n - 1) * (n - 2) / 6 && bounded.scored + bounded.skipped === full.scored);
  deepStrictEqual(bounded.best, full.best);
  deepStrictEqual(actual.map(o => [o.id, o.score]), full.best.map(o => [o.id, o.score]));
  // Isolate each winner, retaining the entire credit graph for evidence.
  const cards = full.best.map(({ members }) => runEngine({ ...q,
    excludeTalentIds: ids.filter(id => !members.includes(id)) }, data, date).opportunities[0]);
  deepStrictEqual(actual, cards);
  return { n, engineMs, setupMs, exhaustiveMs: full.ms, boundedMs: bounded.ms, triples: full.scored,
    skipped: bounded.skipped, atCut: full.atCut, verifiedCards: cards.length, top: full.best.map(e => e.id) };
}
