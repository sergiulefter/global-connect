import { describe, expect, it } from "vitest";
import { durations, mergeConstraints, pitchConstraintsSchema, type PitchConstraint } from "./pitchConstraints";

const next = (request: string, previous: PitchConstraint[] = []) => mergeConstraints(previous, request)!;
const short = next("Vreau un videoclip de 30 de secunde pentru TikTok, fără voiceover.");
const filmed = next("Fă-l într-o singură filmare.", short);

describe("Pitch version requirements", () => {
  it("keeps every explicit direction, leaves earlier versions unchanged and branches from the selected version", () => {
    const final = next("Adaugă și un moment de improvizație.", filmed);
    expect(final).toEqual([
      { kind: "duration", amount: 30, unit: "seconds", limit: "exact" },
      { kind: "platform", name: "TikTok", exclude: false },
      { kind: "feature", name: "voiceover", exclude: true },
      { kind: "feature", name: "oneTake", exclude: false },
      { kind: "feature", name: "improvisation", exclude: false },
    ]);
    expect(short).toEqual(final.slice(0, 3));
    expect(filmed).toEqual(final.slice(0, 4));
    expect(next("Another idea", short)).toEqual([]);
    expect(next("Mai îndrăzneț", final)).toEqual(final);
    expect(next("In an existing format", final)).toEqual(final);
    expect(next("30-second TikTok video without voice-over.")).toEqual(short);
  });

  it("keeps a requested tone through edits and resets on a new idea", () => {
    const comic = next("Make it funnier.", short);
    const later = next("No dialogue.", comic);
    const note = { kind: "note", text: "Make it funnier." };
    expect(next("In one take.", later)).toContainEqual(note);
    expect(next("Mai serios", later)).not.toContainEqual(note);
    expect(next("Altă idee", later)).toEqual([]);
    expect(mergeConstraints(later, "Altă idee", short)).toEqual(short);
    expect(mergeConstraints(later, "Another idea on Instagram", short)).toEqual(next("On Instagram", short));
    expect(next("Another idea, on Instagram", later)).toEqual(next("On Instagram"));
    expect(next("Nu vreau altă idee", later)).toEqual(later);
    expect(later).toContainEqual(note);
  });

  it("overrides duration, platform and voiceover independently", () => {
    const longer = next("Up to 2 minutes. Switch to Instagram instead of TikTok.", filmed);
    expect(longer).toEqual([
      ...filmed.slice(2),
      { kind: "duration", amount: 2, unit: "minutes", limit: "max" },
      { kind: "platform", name: "Instagram", exclude: false },
      { kind: "platform", name: "TikTok", exclude: true },
    ]);
    const result = next("Acum cu voce din off, pe TikTok.", longer);
    expect(result).toHaveLength(4);
    expect(result).toContainEqual({ kind: "feature", name: "voiceover", exclude: false });
    expect(result).toContainEqual(short[1]);
  });

  it.each(["30 secunde și 60 secunde", "TikTok, fără TikTok", "with and without voiceover, add voiceover",
    "Include voting, no voting", "0 seconds"])("blocks conflicting instructions before generation for %s", (text) => {
    expect(mergeConstraints(short, text)).toBeNull();
  });

  it("handles negated lists, compound terms and a new positive destination", () => {
    expect(next("Fără public sau vot, fără să cânte. Pe TikTok.")).toEqual([
      { kind: "feature", name: "audience", exclude: true },
      { kind: "feature", name: "voting", exclude: true },
      { kind: "feature", name: "singing", exclude: true },
      short[1],
    ]);
    expect(next("No audience voting.")).toEqual([{ kind: "feature", name: "voting", exclude: true }]);
    expect(next("Fara votul publicului.")).toEqual(next("No voting."));
    expect(next("Don’t sing.")).toEqual(next("Fără să cânte."));
    expect(next("O singura filmare, fara voiceover.")).toEqual([filmed[3], short[2]]);
    expect(next("A second version, funnier.")).toEqual([]);
  });

  it("distinguishes a new destination from adding one and retains previous denials", () => {
    const both = next("Also on Instagram", next("No YouTube", short));
    expect(both).toContainEqual(short[1]);
    expect(next("Add improvisation, on Instagram", both)).not.toContainEqual(short[1]);
    expect(next("Now on Facebook", both)).toContainEqual({ kind: "platform", name: "YouTube", exclude: true });
    expect(next("Fără TikTok", short)).not.toContainEqual(short[1]);
    expect(next("un spectacol live")).toEqual([]);
  });

  it("understands time units and bounds in both languages", () => {
    expect(durations("cel mult 30 de secunde")).toEqual(durations("up to 30s"));
    expect(durations("cel puțin un minut")).toEqual(durations("at least 1 minute"));
    expect(durations("a 2-minute sketch")).toEqual(durations("2 minute"));
  });

  it("rejects malformed, duplicate or unbounded state at the boundary", () => {
    for (const list of [[...short, short[0]], [{ kind: "platform", name: "Unknown", exclude: false }],
      [{ kind: "feature", name: "singing", exclude: false, extra: true }],
      [{ kind: "note", text: "a".repeat(201) }], [{ kind: "note", text: "hello\nworld" }],
      Array.from({ length: 5 }, (_, i) => ({ kind: "note", text: String(i) }))]) {
      expect(pitchConstraintsSchema.safeParse(list).success).toBe(false);
    }
    const note: PitchConstraint = { kind: "note", text: "Shoot in an empty library." };
    expect(next("Bolder", [note])).toEqual([note]);
  });
});

it("accepts explicit duration replacements and keeps other fields", () => {
  expect(next("45 seconds instead of 30 seconds", short)).toEqual(next("45 seconds", short));
  expect(next("De la 30 de secunde la 45 de secunde", short)).toEqual(next("45 seconds", short));
});

it("keeps a standalone shot direction positive and resolves old versus new platforms", () => {
  expect(next("No voiceover, one take")).toEqual(next("Fără voiceover. Un singur cadru."));
  expect(next("From TikTok to Instagram", short)).toEqual(next("Fără TikTok, pe Instagram", short));
  expect(next("De pe TikTok pe Instagram", short)).toEqual(next("No TikTok, on Instagram", short));
});

it("asks for clarification when a relative edit would contradict a retained duration", () => {
  expect(mergeConstraints(short, "Make it shorter")).toBeNull();
  expect(mergeConstraints(short, "Mai lung")).toBeNull();
  expect(next("Mai scurt, 15 secunde", short)).toEqual(next("15 seconds", short));
  expect(next("Make it shorter")).toEqual([]);
});
