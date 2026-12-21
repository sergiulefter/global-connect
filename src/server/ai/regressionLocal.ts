import { answerQuery } from "../../app/api/opportunities/answer";
import { querySchema } from "../../shared/query";
import { interpretBodySchema, pitchBodySchema } from "../../shared/api";
import type { StoreContent } from "../db/readStore";
import { today } from "../today";
import type { RequestApp } from "./evaluation";
import { interpret } from "./interpret";
import { interpretSystemMessage } from "./interpretPrompt";
import { AiError, createModelClient } from "./modelClient";
import { clearPitchCache, pitch } from "./pitch";
import { PITCH_INSTRUCTIONS } from "./pitchPrompt";

// No HTTP, browser cookies, proposal endpoints or shared response caches.
// Use a fixed Store snapshot, the same validated application functions and
// an isolated Local client. A warm system prefix is still mandatory.
export function localRegression(store: StoreContent, date: string, live: boolean): RequestApp {
  const client = createModelClient({ env: { ...process.env, MODEL_PROVIDER: "local" }, fetch, log: () => {} });
  const system = interpretSystemMessage(store.data, date);
  return async (path, body) => {
    if (path === "/api/opportunities") {
      const query = querySchema.parse((body as { query: unknown }).query);
      const result = answerQuery(query, store, date);
      if (!result.ok) throw Error(result.message);
      return result.value;
    }
    if (!live || !client.managedLocal() || today() !== date) throw Error("Local live checks unavailable");
    const isPitch = path === "/api/ai/pitch";
    if (!isPitch && path !== "/api/ai/interpret") throw Error("Unexpected evaluation endpoint");
    const ready = isPitch ? await client.prepareModel("pitch", PITCH_INSTRUCTIONS)
      : await client.prepareModel("interpret", system);
    if (ready !== "ready") throw Error("Recheck RAM and SSD before resuming");
    try {
      if (isPitch) {
        clearPitchCache();
        const result = await pitch(pitchBodySchema.parse(body), store, date, client.callModel);
        if (result.cached) throw Error("Unexpected cached Pitch");
        return result;
      }
      const { text, current } = interpretBodySchema.parse(body);
      return await interpret(text, store.data, date, client.callModel, system, current);
    } catch (error) {
      if (error instanceof AiError) throw Error(error.code);
      throw error;
    }
  };
}
