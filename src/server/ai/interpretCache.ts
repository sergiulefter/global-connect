import { createHash } from "node:crypto";
import { z } from "zod";
import type { InterpretResult } from "../../shared/api";

type Inputs = { question: string; current?: InterpretResult["query"]; today: string; dataVersion: number; system: string };
const CACHE_SIZE = 200;

export class InterpretCache {
  private readonly answers?: Map<string, InterpretResult>;
  // Evicting completed answers must never start a second call for a question still being read.
  private readonly pending = new Map<string, Promise<InterpretResult>>();

  constructor(private readonly modelIdentity: () => string) {
    // Only an explicit opt-in retains completed answers between demonstrations.
    if (z.literal("true").safeParse(process.env.INTERPRET_RESPONSE_CACHE?.trim()).success) {
      this.answers = new Map();
    }
  }

  async get(inputs: Inputs, ask: () => Promise<InterpretResult>): Promise<InterpretResult> {
    // Keep neither the question nor a copy of the full lists in each key.
    const { question, current, today, dataVersion, system } = inputs;
    const key = createHash("sha256")
      .update(JSON.stringify([this.modelIdentity(), question, current, today, dataVersion, system]))
      .digest("hex");
    if (this.answers) {
      const known = this.answers.get(key);
      if (known) {
        this.answers.delete(key);
        this.answers.set(key, known);
        return structuredClone(known);
      }
    }

    const pending = this.pending.get(key);
    if (pending) return structuredClone(await pending);

    const asked = ask();
    this.pending.set(key, asked);
    try {
      const answer = await asked;
      if (this.answers) {
        this.answers.set(key, answer);
        if (this.answers.size > CACHE_SIZE) this.answers.delete(this.answers.keys().next().value!);
      }
      return structuredClone(answer);
    } finally {
      this.pending.delete(key);
    }
  }
}
