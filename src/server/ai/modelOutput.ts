import type { z } from "zod";

// Steps 3 and 4 of the model client (docs/01-architecture/ai.md): from what
// the model wrote to a value the job can trust. No network here.

/**
 * The JSON object inside the model's text, or null when there is none.
 * Models wrap their answer: a `<think>` block before it, a code fence
 * around it, a sentence after it.
 */
export function jsonTextOf(text: string): string | null {
  const bare = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```[A-Za-z]*/g, "");
  const start = bare.indexOf("{");
  const end = bare.lastIndexOf("}");
  return start === -1 || end < start ? null : bare.slice(start, end + 1);
}

export type Answer<T> = { ok: true; data: T } | { ok: false; problems: string; rules: string[] };

// Issue messages and arbitrary field names can contain model output.
const customRules = new Set(["platform", "next_steps", "sentences", "number", "money"]);
function ruleOf(issue: z.core.$ZodIssue): string {
  if (issue.code === "custom") {
    const rule = issue.params?.rule;
    return typeof rule === "string" && customRules.has(rule) ? rule : "custom";
  }
  const field = issue.path[0];
  return field === "title" || field === "text" ? `${field}_${issue.code}` : issue.code;
}

/** Parses the text and validates it with the schema of the job. The problems go back to the model. */
export function readAnswer<T>(text: string, schema: z.ZodType<T>): Answer<T> {
  const jsonText = jsonTextOf(text);
  if (jsonText === null) return { ok: false, problems: "The answer contains no JSON object.", rules: ["missing_json"] };

  let value: unknown;
  try {
    value = JSON.parse(jsonText);
  } catch (error) {
    return { ok: false, problems: `The answer is not valid JSON: ${(error as Error).message}`, rules: ["invalid_json"] };
  }

  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, data: parsed.data };
  const problems = parsed.error.issues.map((issue) => {
    const field = issue.path.length > 0 ? issue.path.join(".") : "(the object)";
    return `- ${field}: ${issue.message}`;
  });
  return { ok: false, problems: problems.join("\n"), rules: [...new Set(parsed.error.issues.map(ruleOf))] };
}
