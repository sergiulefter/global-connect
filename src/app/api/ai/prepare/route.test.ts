import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readStore } from "@/server/db/readStore";
import { prepareModel } from "@/server/ai/modelClient";
import { unlockHosted } from "@/server/ai/providerSession";
import { POST } from "./route";

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/db/readStore", () => ({ readStore: vi.fn(async () => ({ data: {} })) }));
vi.mock("@/server/ai/interpretPrompt", () => ({ interpretSystemMessage: () => "current Interpret" }));
vi.mock("@/server/ai/extractPrompt", () => ({ extractSystemMessage: () => "current Extract" }));
vi.mock("@/server/ai/pitchPrompt", () => ({ PITCH_INSTRUCTIONS: "current Pitch" }));
vi.mock("@/server/ai/modelClient", async (original) => ({
  ...await original<typeof import("@/server/ai/modelClient")>(),
  prepareModel: vi.fn(),
}));

const url = "https://app.test/api/ai/prepare";
const send = (body: unknown, headers: Record<string, string> = {}) => POST(new Request(url, {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
}));

beforeEach(() => {
  vi.stubEnv("LOCAL_MODEL_MANAGER", "true");
  vi.mocked(prepareModel).mockResolvedValue("ready");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("prepares Interpret and Pitch on Ask, sharing a pending startup", async () => {
  vi.mocked(prepareModel).mockResolvedValueOnce("preparing");
  expect(await (await send({ page: "/app" })).json()).toEqual({ state: "preparing" });
  expect(vi.mocked(prepareModel).mock.calls).toEqual([["interpret", "current Interpret"], ["pitch", "current Pitch"]]);
});

it("only prepares Extract on Edit", async () => {
  expect(await (await send({ page: "/app/edit" })).json()).toEqual({ state: "ready" });
  expect(vi.mocked(prepareModel).mock.calls).toEqual([["extract", "current Extract"]]);
});

it("rejects other pages, extra fields, and cross-site calls before reading data", async () => {
  for (const body of [{ page: "/" }, { page: "/app", system: "inject" }, {}]) {
    expect((await send(body)).status).toBe(400);
  }
  expect((await send({ page: "/app" }, { "sec-fetch-site": "cross-site" })).status).toBe(400);
  expect(readStore).not.toHaveBeenCalled();
  expect(prepareModel).not.toHaveBeenCalled();
});

it("skips the Store and models for hosted sessions and unmanaged providers", async () => {
  vi.stubEnv("HOSTED_ACCESS_PASSWORD", "test-only");
  const session = unlockHosted(new Request(url), "test-only");
  if (session.error) throw Error(session.error);
  expect(await (await send({ page: "/app" }, { cookie: session.cookie })).json()).toEqual({ state: "disabled" });
  vi.stubEnv("LOCAL_MODEL_MANAGER", "false");
  expect(await (await send({ page: "/app" })).json()).toEqual({ state: "disabled" });
  expect(readStore).not.toHaveBeenCalled();
  expect(prepareModel).not.toHaveBeenCalled();
});
