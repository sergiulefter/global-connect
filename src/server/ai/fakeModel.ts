import { createModelClient } from "./modelClient";

// For tests of the three jobs: the real model client, with a model that is
// a list of answers. Nothing here touches the network.

export type SentPrompt = { system: string; user: string; model: string };

/** A model client whose model gives these answers, one per call; an object is sent as JSON. */
export function fakeModel(...answers: (object | string)[]) {
  const sent: SentPrompt[] = [];
  const queue = [...answers];
  const fetchFake = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { model, messages } = JSON.parse(String(init?.body)) as { model: string; messages: { content: string }[] };
    sent.push({ system: messages[0].content, user: messages[1].content, model });
    const answer = queue.shift() ?? {};
    const content = typeof answer === "string" ? answer : JSON.stringify(answer);
    return Response.json({ choices: [{ message: { role: "assistant", content } }] });
  }) as typeof fetch;
  const env = { MODEL_PROVIDER: "local", LOCAL_BASE_URL: "http://model.test/v1", LOCAL_MODEL: "accurate", LOCAL_FAST_MODEL: "fast" };
  return { ...createModelClient({ env, fetch: fetchFake, log: () => {} }), sent };
}
