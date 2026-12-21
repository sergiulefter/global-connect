import { expect, it, vi } from "vitest";
import { testData } from "../../engine/testData";
import { TODAY } from "./pitchCards";
import { fakeModel } from "./fakeModel";
import { extract } from "./extract";
import { applyChange } from "../proposals/apply";
import { resultOf } from "../proposals/result";
import type { DbOrTransaction } from "../db/client";

const data = testData({ talents: [{ id: "tal_inna", unavailable: [["2027-02-10", "2027-02-20"]] }] });
data.talents[0].name = "INNA";
data.unavailability[0].id = "una_inna";
data.unavailability[0].reason = "Turneu extern";

const ask = (text: string) => extract(text, "ro", data, TODAY, fakeModel().callModel);
it.each(["INNA este din nou disponibilă doar pe 15 februarie 2027.", "INNA is free on February 15, 2027.",
  "INNA is available again on 2027-02-15."])("proposes only the requested day for %s", async (text) => {
  const drafts = await ask(text);
  expect(drafts).toHaveLength(1);
  const [change] = drafts;
  expect(change).toMatchObject({ action: "edit", entity: "unavailability", recordId: "una_inna",
    after: { availableFrom: "2027-02-15", availableTo: "2027-02-15" } });
  expect(change.summary).toContain("INNA");
  const kept = resultOf(change, data).unavailability.filter((b) => b.talentId === "tal_inna");
  expect(kept.map((b) => [b.startDate, b.endDate])).toEqual([["2027-02-10", "2027-02-14"], ["2027-02-16", "2027-02-20"]]);
  const where = vi.fn(), values = vi.fn(), set = vi.fn(() => ({ where }));
  const tx = { update: () => ({ set }), insert: () => ({ values }) };
  await applyChange(tx as unknown as DbOrTransaction, change, change.source, new Date());
  expect(set).toHaveBeenCalledWith(expect.objectContaining({ endDate: "2027-02-14", reason: "Turneu extern" }));
  expect(values).toHaveBeenCalledWith(expect.objectContaining({ startDate: "2027-02-16", reason: "Turneu extern" }));
});

it("clips ranges and only removes a whole block if covered", async () => {
  const [partial] = await ask("INNA e liberă între 8 februarie 2027 și 12 februarie 2027");
  expect(partial.after).toEqual({ availableFrom: "2027-02-10", availableTo: "2027-02-12" });
  expect((await ask("INNA is free from 2027-02-10 to 2027-02-20"))[0].action).toBe("remove");
});
it.each(["February 29, 2027", "2027-02-12 and 2027-02-15", "February 14", "2027-03-15"])(
  "does not widen invalid, separate, ambiguous or non-overlapping dates %s", async (date) => {
    expect(await ask("INNA is available on " + date)).toEqual([]);
  });
