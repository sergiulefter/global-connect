import { describe, expect, it, vi } from "vitest";
import { ACTIVE_DATA_TABLES } from "../../shared/activeData";
import type { Db } from "./client";
import { readActiveData, readStore } from "./readStore";

const lists = (name: string) => ({
  ...Object.fromEntries(ACTIVE_DATA_TABLES.map((table) => [table, []])),
  divisions: [{ id: "div_b", name }, { id: "div_a", name: "First" }],
});
const version = { dataVersion: 1, transactionId: "111", pendingProposalCount: 0 };
const result = (row: unknown) => ({ rows: [row] });

describe("Store snapshots", () => {
  it("checks pending Proposals on every read and refreshes Active Data on approval", async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce(result({ ...version, data: lists("Before") }))
      .mockResolvedValueOnce(result({ ...version, data: null, pendingProposalCount: 1 }))
      .mockResolvedValueOnce(result({ ...version, dataVersion: 2, transactionId: "222", data: lists("After") }));
    const db = { execute } as unknown as Db;
    const before = await readStore(db);
    expect(before.data.divisions.map((row) => row.name)).toEqual(["First", "Before"]);
    const pending = await readStore(db);
    expect(pending.data).toBe(before.data);
    expect(pending.pendingProposalCount).toBe(1);
    const approved = await readStore(db);
    expect(approved.data.divisions[1].name).toBe("After");
    expect(approved.dataVersion).toBe(2);
    expect(approved.pendingProposalCount).toBe(0);
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it("a reset can replace Data Version 1 with a different Data Version 1", async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce(result({ ...version, data: lists("Before") }))
      .mockResolvedValueOnce(result({ ...version, transactionId: "222", data: lists("Reset") }));
    const db = { execute } as unknown as Db;
    await readStore(db);
    expect((await readStore(db)).data.divisions[1].name).toBe("Reset");
  });

  it("never serves an old snapshot if the new one is invalid or the Store is unavailable", async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce(result({ ...version, data: lists("Before") }))
      .mockResolvedValueOnce(result({ ...version, dataVersion: 2, data: {} }))
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error("offline"));
    const db = { execute } as unknown as Db;
    await readStore(db);
    await expect(readStore(db)).rejects.toThrow();
    await expect(readStore(db)).rejects.toThrow("no Data Version");
    await expect(readStore(db)).rejects.toThrow("offline");
  });

  it("finishes a delayed read with its own snapshot even if a newer one arrived first", async () => {
    let finish!: (value: ReturnType<typeof result>) => void;
    const delayed = new Promise<ReturnType<typeof result>>((resolve) => { finish = resolve; });
    const execute = vi.fn()
      .mockResolvedValueOnce(result({ ...version, data: lists("Before") }))
      .mockReturnValueOnce(delayed)
      .mockResolvedValueOnce(result({ ...version, dataVersion: 2, transactionId: "222", data: lists("After") }));
    const db = { execute } as unknown as Db;
    await readStore(db);
    const earlier = readStore(db);
    expect((await readStore(db)).data.divisions[1].name).toBe("After");
    finish(result({ ...version, data: null }));
    expect((await earlier).data.divisions[1].name).toBe("Before");
  });

  it("reads within an approval never reuse a snapshot", async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce(result(lists("Before")))
      .mockResolvedValueOnce(result(lists("After")));
    const tx = { execute } as unknown as Db;
    expect((await readActiveData(tx)).divisions[1].name).toBe("Before");
    expect((await readActiveData(tx)).divisions[1].name).toBe("After");
  });
});
