import { describe, expect, it } from "vitest";
import { z } from "zod";
import { jsonTextOf, readAnswer } from "./modelOutput";

describe("jsonTextOf: the JSON object inside what the model wrote", () => {
  it("keeps a bare object as it is", () => {
    expect(jsonTextOf('{"a": 1}')).toBe('{"a": 1}');
  });

  it("removes a <think> block, also one with braces in it", () => {
    expect(jsonTextOf('<think>\nMaybe {"a": 2}?\n</think>\n{"a": 1}')).toBe('{"a": 1}');
  });

  it("removes a code fence, with or without a language", () => {
    expect(jsonTextOf('```json\n{"a": 1}\n```')).toBe('{"a": 1}');
    expect(jsonTextOf('```\n{"a": 1}\n```')).toBe('{"a": 1}');
  });

  it("keeps the text from the first { to the last }", () => {
    expect(jsonTextOf('Here it is: {"a": {"b": 1}} Hope it helps.')).toBe('{"a": {"b": 1}}');
  });

  it("is null when there is no object", () => {
    expect(jsonTextOf("I cannot answer that.")).toBeNull();
    expect(jsonTextOf("")).toBeNull();
    expect(jsonTextOf("} then {")).toBeNull();
  });
});

describe("readAnswer: parse, then validate with the schema of the job", () => {
  const schema = z.strictObject({ title: z.string().max(5), count: z.number().int() });

  it("returns the value the schema accepts", () => {
    expect(readAnswer('```json\n{"title": "abc", "count": 2}\n```', schema)).toEqual({
      ok: true,
      data: { title: "abc", count: 2 },
    });
  });

  it("says so when there is no JSON object", () => {
    expect(readAnswer("No.", schema)).toEqual({ ok: false, problems: "The answer contains no JSON object.", rules: ["missing_json"] });
  });

  it("says so when the object is not valid JSON", () => {
    const answer = readAnswer('{"title": "abc", count}', schema);
    expect(answer.ok).toBe(false);
    expect(answer.ok ? "" : answer.problems).toMatch(/^The answer is not valid JSON/);
  });

  it("names each field the schema rejects, for the model to correct", () => {
    const answer = readAnswer('{"title": "too long", "count": 1.5}', schema);
    expect(answer.ok).toBe(false);
    const lines = (answer.ok ? "" : answer.problems).split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^- title: /);
    expect(lines[1]).toMatch(/^- count: /);
  });
});
