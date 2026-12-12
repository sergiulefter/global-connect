import { createHash } from "node:crypto";
import type { InterpretAnswer } from "../../shared/api";

type Inputs = { question: string; today: string; dataVersion: number; system: string };
const CACHE_SIZE = 200;

export class InterpretCache {
  private readonly answers = new Map<string, InterpretAnswer>();
  // Evicting completed answers must never start a second call for a question still being read.
  private readonly pending = new Map<string, Promise<InterpretAnswer>>();

  constructor(private readonly modelIdentity: () => string) {}

  async get(inputs: Inputs, ask: () => Promise<InterpretAnswer>): Promise<InterpretAnswer> {
    // Keep neither the question nor a copy of the full lists in each key.
    const { question, today, dataVersion, system } = inputs;
    const key = createHash("sha256")
      .update(JSON.stringify([this.modelIdentity(), question, today, dataVersion, system]))
      .digest("hex");
    const known = this.answers.get(key);
    if (known) {
      this.answers.delete(key);
      this.answers.set(key, known);
      return structuredClone(known);
    }

    const pending = this.pending.get(key);
    if (pending) return structuredClone(await pending);

    const asked = ask();
    this.pending.set(key, asked);
    try {
      const answer = await asked;
      this.answers.set(key, answer);
      if (this.answers.size > CACHE_SIZE) this.answers.delete(this.answers.keys().next().value!);
      return structuredClone(answer);
    } finally {
      this.pending.delete(key);
    }
  }
}
