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
  const slips = new Map<string, Set<string>>();
  const firstNames = new Map<string, Set<string>>();
  const pairs = [...text.matchAll(/(?<![\p{L}\p{N}])(?=([\p{L}\p{N}]{3,}) ([\p{L}\p{N}]{3,})(?![\p{L}\p{N}]))/gu)];
  for (const t of data.talents) {
    for (const alias of talentNames(t.name)) {
      const [first, last, more] = alias.split(" ");
      if (last && !more) {
        if (text.includes(first)) {
          const ids = firstNames.get(first) ?? new Set<string>();
          firstNames.set(first, ids.add(t.id));
        }
        // A shorter alias ("Teo") must not hide a complete name ("Teo
        // Zeciu"). Require one intact word and a single slip in the other.
        for (const [, a, b] of pairs) {
          if (!(a === first && b !== last && nearly(b, last, 1) ||
                b === last && a !== first && nearly(a, first, 1))) continue;
          const name = a + " " + b;
          const ids = slips.get(name) ?? new Set<string>();
          slips.set(name, ids.add(t.id));
        }
      }
      for (const name of alias.endsWith("a") ? [alias, alias.slice(0, -1) + "ei"] : [alias]) {
        if (!text.includes(name)) continue;
        const ids = candidates.get(name) ?? new Set<string>();
        candidates.set(name, ids.add(t.id));
      }
    }
  }
  for (const [name, ids] of slips) {
    if (!candidates.has(name)) candidates.set(name, ids);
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
  // Only a remaining standalone first name is ambiguous. A complete
  // stage name such as Andra has already been consumed above.
  for (const [first, values] of firstNames) {
    if (values.size < 2) continue;
    for (const hit of text.matchAll(wordPattern(first))) {
      const after = text.slice(hit.index + first.length).trimStart();
      if (/^(?:$|[,.!?&]|(?:si|and|cu|with)\b)/.test(after)) ambiguous = true;
    }
  }
  return { ids, ambiguous, rest: text };
}

/** Whether two words differ by a typing slip: one letter, or two in a long name. Swapped neighbours count once. */
function nearly(a: string, b: string, allowed = Math.min(a.length, b.length) < 4 ? 0 : a.length < 8 ? 1 : 2) {
  if (Math.abs(a.length - b.length) > allowed) return false;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j++) {
      const change = rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]);
      rows[i][j] = Math.min(change, rows[i - 1][j] + 1, rows[i][j - 1] + 1);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length] <= allowed;
}

/** Whether the whole name is the name of this Talent with a typing slip. */
export function misspells(name: string, id: string | null, data: ActiveData) {
  const talent = data.talents.find((t) => t.id === id);
  return !!talent && talentNames(talent.name).some((alias) => nearly(normalized(name), alias));
}

/**
 * Every Talent the question can mean: the exact mentions, a name with a
 * typing slip, and one word of a name that no other Talent has ("Bordea").
 * It only confirms an id the model chose and never chooses one.
 */
export function talentReferences(input: string, data: ActiveData) {
  const { ids, rest } = talentMentions(input, data);
  const said = rest.split(/[^\p{L}\p{N}|]+/u).filter(Boolean);
  const shared = new Map<string, number>();
  const names = data.talents.map((t) => ({ id: t.id, aliases: talentNames(t.name) }));
  for (const { aliases } of names) {
    for (const word of new Set(aliases.flatMap((a) => a.split(" ")))) shared.set(word, (shared.get(word) ?? 0) + 1);
  }
  const references = new Set(ids);
  for (const { id, aliases } of names) {
    const found = aliases.some((alias) => {
      const size = alias.split(" ").length;
      return said.some((word, i) => nearly(said.slice(i, i + size).join(" "), alias) ||
        (size > 1 && word.length >= 4 && shared.get(word) === 1 && alias.split(" ").includes(word)));
    });
    if (found) references.add(id);
  }
  return references;
}
