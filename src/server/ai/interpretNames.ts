import type { ActiveData } from "../../shared/activeData";
import { plain, wordPattern } from "./interpretEvidence";

// Preserve clause boundaries. Punctuation inside stage names can appear
// as spaces or be omitted (Connect-R, Connect R, ConnectR).
const normalized = (s: string) => plain(s).replace(/[-’'()]/g, " ").replace(/\s+/g, " ").trim();

export function talentNames(name: string) {
  const full = plain(name);
  const parts = /^(.+?) \(([^()]+)\)$/.exec(full);
  const names = parts ? [full, parts[1], parts[2]] : [full];
  return [...new Set(names.flatMap((n) => [normalized(n), normalized(n.replace(/[-']/g, ""))]).filter(Boolean))];
}

export function namedTalents(name: string, data: ActiveData) {
  const key = normalized(name);
  return data.talents.filter((t) => talentNames(t.name).includes(key));
}

export function talentMentions(input: string, data: ActiveData) {
  let text = normalized(input);
  const candidates = new Map<string, Set<string>>();
  for (const t of data.talents) {
    for (const alias of talentNames(t.name)) {
      for (const name of alias.endsWith("a") ? [alias, alias.slice(0, -1) + "ei"] : [alias]) {
        if (!text.includes(name)) continue;
        const ids = candidates.get(name) ?? new Set<string>();
        candidates.set(name, ids.add(t.id));
      }
    }
  }
  const ids = new Set<string>();
  let ambiguous = false;
  for (const [name, values] of [...candidates].sort(([a], [b]) => b.length - a.length)) {
    text = text.replace(wordPattern(name), () => {
      if (values.size > 1) ambiguous = true;
      for (const id of values) ids.add(id);
      return " | ";
    });
  }
  return { ids, ambiguous };
}
