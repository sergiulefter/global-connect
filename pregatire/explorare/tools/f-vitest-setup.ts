// Agent F: setup pentru f-vitest.config.ts. Înregistrează, pentru fiecare test, câte fakeModel s-au creat,
// câte răspunsuri scriptate au primit și câte apeluri la model s-au făcut. Nu modifică nimic în src/.
import { afterEach, expect, vi } from "vitest";
import { appendFileSync } from "node:fs";

const OUT = process.env.F_TRACE_OUT!;
const created: { answers: number; sent: unknown[] }[] = [];

vi.mock("../../../src/server/ai/fakeModel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../src/server/ai/fakeModel")>();
  return {
    ...actual,
    fakeModel: (...answers: (object | string)[]) => {
      const m = actual.fakeModel(...answers);
      created.push({ answers: answers.length, sent: m.sent });
      return m;
    },
  };
});

afterEach(() => {
  const s = expect.getState();
  appendFileSync(OUT, JSON.stringify({
    file: (s.testPath ?? "").replace(/\\/g, "/").split("/").pop(),
    name: s.currentTestName,
    fakes: created.length,
    scripted: created.reduce((n, c) => n + c.answers, 0),
    modelCalls: created.reduce((n, c) => n + c.sent.length, 0),
  }) + "\n");
  created.length = 0;
});
