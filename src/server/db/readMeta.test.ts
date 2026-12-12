import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { expect, it, vi } from "vitest";
import type { Db } from "./client";
import { readMeta } from "./readMeta";
import { readStore } from "./readStore";

const lists = {
  talents: [], projects: [], brands: [], divisions: [], genres: [], skills: [], brandCategories: [], audienceSegments: [],
  projectTalents: [{ projectId: "p", talentId: "b" }, { projectId: "p", talentId: "a" }],
};
const row = { data: lists, dataVersion: 1, transactionId: "111", pendingProposalCount: 0 };

it("selects just the nine catalogue tables in a single statement and orders Project links", async () => {
  const execute = vi.fn<(query: SQL) => Promise<{ rows: typeof row[] }>>().mockResolvedValue({ rows: [row] });
  const db = { execute } as unknown as Db;
  const { data } = await readMeta(db);
  expect(execute).toHaveBeenCalledOnce();
  const statement = new PgDialect().sqlToQuery(execute.mock.calls[0][0]).sql;
  expect(statement.match(/json_agg/g)).toHaveLength(9);
  expect(statement).toContain('"project_talents"."talent_id"');
  expect(statement).not.toMatch(/"fee"|"role"|"bio"|"budget"|"source"|"updated_at"|"restrictions"/);
  expect(data.projectTalents.map((link) => link.talentId)).toEqual(["a", "b"]);
});

it("refreshes pending counts and observes an approval without sharing partial data with the Engine", async () => {
  const next = { ...lists, divisions: [{ id: "div_1", name: "One" }] };
  const execute = vi.fn()
    .mockResolvedValueOnce({ rows: [row] })
    .mockResolvedValueOnce({ rows: [{ ...row, pendingProposalCount: 1, data: null }] })
    .mockResolvedValueOnce({ rows: [{ ...row, transactionId: "222", dataVersion: 2, data: next }] })
    .mockResolvedValueOnce({ rows: [{ ...row, transactionId: "222", dataVersion: 2, data: null }] });
  const db = { execute } as unknown as Db;
  const initial = await readMeta(db);
  const pending = await readMeta(db);
  expect(pending.data).toBe(initial.data);
  expect(pending.pendingProposalCount).toBe(1);
  const approved = await readMeta(db);
  expect(approved.data.divisions).toEqual(next.divisions);
  expect(approved.pendingProposalCount).toBe(0);
  // A full read must still ask for its own data, even at the same revision.
  await expect(readStore(db)).rejects.toThrow();
  expect(new PgDialect().sqlToQuery(execute.mock.calls[3][0]).params).toEqual([null, null]);
});
