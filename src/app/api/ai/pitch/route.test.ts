import { expect, it, vi } from "vitest";
import { readStore } from "@/server/db/readStore";
import { cardOf, data, STEP_1 } from "@/server/ai/pitchCards";
import { POST } from "./route";

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/db/readStore", () => ({ readStore: vi.fn() }));
vi.mock("@/server/ai/pitch", () => ({ pitch: async () => ({ cached: false }) }));

it.each([1, 2])("checks version %i again after generating the Pitch", async (version) => {
  const snapshot = { data, dataVersion: 1, pendingProposalCount: 0 };
  vi.mocked(readStore).mockResolvedValueOnce(snapshot).mockResolvedValueOnce({ ...snapshot, dataVersion: version });
  const result = await POST(new Request("https://app.test/api/ai/pitch", {
    method: "POST", body: JSON.stringify(cardOf(STEP_1)),
  }));
  expect(result.status).toBe(version === 1 ? 200 : 400);
});
