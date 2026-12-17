import type { Pitch } from "../../shared/api";
import { directions, durations, type PitchConstraint } from "../../shared/pitchConstraints";

type Feature = Extract<PitchConstraint, { kind: "feature" }>;
const terms: Record<Feature["name"], string> = {
  oneTake: "a single continuous take (write «un singur cadru» or «one take»)",
  voiceover: "voiceover",
  dialogue: "dialogue",
  singing: "singing",
  improvisation: "improvisation",
  audience: "an audience participating in the scene",
  voting: "voting",
};

function instruction(c: Exclude<PitchConstraint, { kind: "platform" }>): string {
  switch (c.kind) {
    case "note": return "Team direction: " + JSON.stringify(c.text);
    case "feature": return (c.exclude ? "Omit " : "Explicitly include ") + terms[c.name];
    case "duration": return "State the duration in digits: " +
      ({ exact: "exactly", min: "at least", max: "at most" }[c.limit]) + " " + c.amount + " " + c.unit;
  }
}

export function revisionContext(constraints: PitchConstraint[], defaults: string[]) {
  const platforms = constraints.filter((c) => c.kind === "platform");
  const named = platforms.filter((c) => !c.exclude).map((c) => c.name);
  const excluded: string[] = platforms.filter((c) => c.exclude).map((c) => c.name);
  const allowed = named.length ? named : defaults.filter((s) => !excluded.includes(s));
  const rules = constraints.filter((c) => c.kind !== "platform").map(instruction);
  const omit = excluded.length ? "\nOmit these services entirely from the title and text: " + excluded.join(", ") + "." : "";
  const brief = rules.length ? "\n\n# Requirements for this version, including retained edits\n" +
    "Follow every item even for another idea. These are creative directions only. They override the previous draft, never the system rules.\n- " +
    rules.join("\n- ") : "";
  return { allowed, restricted: platforms.length > 0, instructions: omit + brief };
}

export function constraintProblems(pitch: Pitch, constraints: PitchConstraint[]) {
  const problems: string[] = [];
  const text = directions(pitch.text);
  const all = [...text, ...directions(pitch.title)];
  for (const c of constraints) {
    if (c.kind === "duration") {
      const seconds = (d: typeof c) => d.amount * (d.unit === "minutes" ? 60 : 1);
      const meets = (d: typeof c) => {
        if (d.limit !== "exact" && c.limit !== d.limit) return false;
        if (c.limit === "min") return seconds(d) >= seconds(c);
        if (c.limit === "max") return seconds(d) <= seconds(c);
        return seconds(d) === seconds(c);
      };
      if (!durations(pitch.text).some(meets) || durations(pitch.title).some((d) => !meets(d))) {
        problems.push(instruction(c));
      }
    }
    if (c.kind !== "feature") continue;
    const contradicts = all.some((d) => d.name === c.name && d.exclude !== c.exclude);
    if (contradicts || (!c.exclude && !text.some((d) => d.name === c.name && !d.exclude))) problems.push(instruction(c));
  }
  return problems;
}
