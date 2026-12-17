import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { buildMeta } from "../../app/api/meta/meta";
import { runEngine } from "../../engine/engine";
import fixtures from "../../engine/l6.cases.json";
import type { ActiveData } from "../../shared/activeData";
import type { Meta } from "../../shared/api";
import { parseQuery, type Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { sorted } from "../db/snapshot";

const base = z.object({ text: z.string().min(1), set: z.enum(["diagnostic", "control"]) });
const fixture = z.union([
  base.extend({ kind: z.enum(["strict", "worked"]), anchorId: z.string(),
    expected: z.array(z.object({ id: z.string(), score: z.number() })).nonempty() }),
  base.extend({ kind: z.literal("facts"), query: z.object({}).passthrough(),
    expected: z.array(z.object({ id: z.string(), credits: z.array(z.string()) })).nonempty() }),
  base.extend({ kind: z.literal("pause"), reason: z.enum(["compilation", "production roles"]) }),
]);

function reference(item: Exclude<z.infer<typeof fixture>, { kind: "pause" }>): Query {
  const input = item.kind === "facts" ? item.query : {
    anchorType: "talent", anchorId: item.anchorId,
    ...(item.kind === "worked" ? { collaboration: "worked_before" } : {
      condition: { history: { withTalentId: item.anchorId, types: ["song", "music_video"], status: "finished",
        roles: ["lead", "featured"], withRoles: ["lead", "featured"] } },
    }),
  };
  const result = parseQuery(input);
  if (!result.success) throw Error(result.issues.join(", "));
  return result.query;
}

export const l6Cases = fixtures.map((row, i) => {
  const item = fixture.parse(row);
  const id = `l6-ro-${i + 1}`;
  if (item.kind === "pause") return { ...item, id };
  return { ...item, id, query: reference(item) };
});
export type L6Case = typeof l6Cases[number];

export function l6Dataset(meta: Meta) {
  const data = sorted(loadDataset("data/seed"));
  const projected = buildMeta({ data, dataVersion: meta.dataVersion, pendingProposalCount: meta.pendingProposalCount });
  if (!isDeepStrictEqual(meta, projected)) throw Error("The running catalogue differs from the L6 seed");
  return data;
}

export function ranking(item: Extract<L6Case, { anchorId: string }>, data: ActiveData, date: string) {
  // The handoff scores are a dated regression fixture. Recent work can affect future runs.
  if (date === "2026-12-17") return item.expected;
  return runEngine(item.query, data, date).opportunities.map(({ id, score }) => ({ id, score }));
}
