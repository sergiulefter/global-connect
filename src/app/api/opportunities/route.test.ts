import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { StoreContent } from "@/server/db/readStore";
import { readSeedFiles } from "@/server/db/seedFiles";
import { answerSchema } from "@/shared/api";
import { errorBodySchema } from "@/shared/errors";

const seed = readSeedFiles(join(process.cwd(), "data/seed"));
const readStoreMock = vi.fn<() => Promise<StoreContent>>();

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/db/readStore", () => ({ readStore: () => readStoreMock() }));
vi.mock("@/server/today", () => ({ today: () => "2026-12-13" }));

import { POST } from "./route";

const jsonRequest = (body: unknown) =>
  new Request("http://localhost:3000/api/opportunities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /api/opportunities route", () => {
  it("runs the real Engine on a Project Anchor Query and validates against the api.md schema", async () => {
    readStoreMock.mockResolvedValueOnce({ data: seed, dataVersion: 3, pendingProposalCount: 0 });

    const response = await POST(
      jsonRequest({
        query: {
          anchorType: "project",
          anchorId: "prj_a_fost_o_gluma",
          periodStart: "2027-01-01",
          periodEnd: "2027-01-31",
          roles: ["guest"],
        },
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    const parsed = answerSchema.parse(body);
    expect(parsed.dataVersion).toBe(3);
    expect(parsed.anchor).toEqual({
      type: "project",
      id: "prj_a_fost_o_gluma",
      name: "A fost o Glumă cu Bordea și Micutzu",
    });
    expect(parsed.query.resultType).toBe("people");
    expect(parsed.query.goal).toBe("similar_audience");
    expect(parsed.opportunities.length).toBeGreaterThan(0);
    expect(parsed.opportunities[0].members[0].id).toBe("tal_dracea");
  });

  it("fills defaults for an empty Query (groups of 2 without an Anchor)", async () => {
    readStoreMock.mockResolvedValueOnce({ data: seed, dataVersion: 1, pendingProposalCount: 0 });

    const response = await POST(jsonRequest({ query: {} }));
    expect(response.status).toBe(200);
    const parsed = answerSchema.parse(await response.json());
    expect(parsed.anchor).toBeNull();
    expect(parsed.query.resultType).toBe("groups");
    expect(parsed.query.groupSize).toBe(2);
    expect(parsed.opportunities.length).toBe(10);
  });

  it("rejects malformed JSON, wrong envelope, invalid Query rules, and unknown ids with 400 invalid_request", async () => {
    const badJson = await POST(
      new Request("http://localhost:3000/api/opportunities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not json",
      }),
    );
    expect(badJson.status).toBe(400);
    expect(errorBodySchema.parse(await badJson.json()).error.code).toBe("invalid_request");

    const badEnvelope = await POST(jsonRequest({ query: {}, extra: true }));
    expect(badEnvelope.status).toBe(400);
    expect(errorBodySchema.parse(await badEnvelope.json()).error.code).toBe("invalid_request");

    const badRule = await POST(jsonRequest({ query: { resultType: "groups", intent: "facts" } }));
    expect(badRule.status).toBe(400);
    expect(errorBodySchema.parse(await badRule.json()).error.code).toBe("invalid_request");

    readStoreMock.mockResolvedValueOnce({ data: seed, dataVersion: 1, pendingProposalCount: 0 });
    const unknownId = await POST(
      jsonRequest({ query: { anchorType: "project", anchorId: "prj_does_not_exist" } }),
    );
    expect(unknownId.status).toBe(400);
    expect(errorBodySchema.parse(await unknownId.json()).error.code).toBe("invalid_request");
  });
});
