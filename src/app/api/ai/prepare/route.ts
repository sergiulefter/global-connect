import { z } from "zod";
import { extractSystemMessage } from "@/server/ai/extractPrompt";
import { interpretSystemMessage } from "@/server/ai/interpretPrompt";
import { forRequest, managedLocal, prepareModel } from "@/server/ai/modelClient";
import { PITCH_INSTRUCTIONS } from "@/server/ai/pitchPrompt";
import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { today } from "@/server/today";
import { ERROR_STATUS, errorBody } from "@/shared/errors";

const input = z.strictObject({ page: z.enum(["/app", "/app/edit"]) });
const invalid = () => Response.json(errorBody("invalid_request", "Expected an Ask or Edit page"), { status: 400 });

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") return invalid();
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid();

  return forRequest(request, async () => {
    try {
      if (!managedLocal()) return Response.json({ state: "disabled" });
      const { data } = await readStore(getDb());
      const date = today();
      const jobs = parsed.data.page === "/app/edit"
        ? [prepareModel("extract", extractSystemMessage(data, date))]
        : [prepareModel("interpret", interpretSystemMessage(data, date)), prepareModel("pitch", PITCH_INSTRUCTIONS)];
      const results = await Promise.all(jobs);
      return Response.json({ state: results.every((s) => s === "ready") ? "ready" : "preparing" });
    } catch {
      return Response.json(errorBody("ai_unreachable", "Local preparation failed"), { status: ERROR_STATUS.ai_unreachable });
    }
  });
}
