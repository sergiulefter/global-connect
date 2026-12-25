import { displayedMembers } from "@/components/displayedMembers";
import type { Answer, Meta } from "@/shared/api";
import type { Condition } from "@/shared/condition";
import type { Opportunity } from "@/shared/opportunity";
import { replaceMember, sameQuery, type Turn } from "./conversation-state";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[,.!?;:]/g, " ").replace(/\s+/g, " ").trim();

// A return to everyone after narrowing the roster is a reference to
// the previous list in this tab. Never cross an anchor or role change.
export function previousRoster(input: string, turns: Turn[]) {
  const text = plain(input).replace(/^(?:de fapt |actually )/, "").replace(/ (?:te rog|please)$/, "");
  if (!/^(?:(?:hai sa ne intoarcem|sa ne intoarcem|hai sa revenim|sa revenim|revenim|inapoi)(?: inapoi)? la toti|(?:let's )?(?:go )?back to everyone)$/.test(text)) return;
  const previous = turns.at(-2);
  const current = turns.at(-1);
  if (!previous || !current || previous.paused || current.paused ||
      !current.query.talentTypes.length || previous.query.talentTypes.length) return;
  if (sameQuery({ ...current.query, talentTypes: [] }, previous.query)) return previous;
}

const ordinals = [
  ["primul", "prima", "first"], ["a doua", "al doilea", "second"],
  ["a treia", "al treilea", "third"], ["a patra", "al patrulea", "fourth"],
  ["a cincea", "al cincilea", "fifth"], ["a sasea", "al saselea", "sixth"],
  ["a saptea", "al saptelea", "seventh"], ["a opta", "al optulea", "eighth"],
  ["a noua", "al noualea", "ninth"], ["a zecea", "al zecelea", "tenth"],
];

function indexOf(text: string) {
  const number = text.replace(/^(?:cea|cel) de[- ]/, "").replace(/\b(varianta|optiunea|rezultatul|perechea|grupul|option|result|pair|group|the|invitat|invitata|guest|member|person|one|membru|persoana|numarul|number)\b/g, "")
    .replace(/#/g, "").replace(/\s+/g, " ").trim();
  return /^\d+$/.test(number) ? Number(number) - 1 : ordinals.findIndex((a) => a.includes(number));
}

type FollowUp =
  | { kind: "choose"; index: number }
  | { kind: "clarify" }
  | { kind: "compare"; indices: [number, number] }
  | { kind: "ideas" | "projects"; count?: number }
  | { kind: "replace"; card: Opportunity; id: string; requirement?: Condition; excludeShown: boolean };

const clarify = { kind: "clarify" } as const;

// Ordinals are resolved against an explicit, visible result. Unsupported
// modifiers cannot be dropped or translated into a different search.
export function followUp(input: string, data: Answer, selected: Opportunity | null, meta: Meta): FollowUp | null {
  const text = plain(input).replace(/^(?:te rog |please )/, "").replace(/ (?:te rog|please)$/, "")
    .replace(/\b(pastreaz|schimb)-o\b/g, "$1a");
  const count = data.facts?.length ?? data.opportunities.length;
  const compare = text.match(/^(?:compara|compare) (.+?) (?:cu|si|and|with|vs) (.+)$/);
  if (compare) {
    const [a, b] = compare.slice(1).map(indexOf);
    if (a !== b && [a,b].every((i) => i >= 0 && i < data.opportunities.length)) return { kind: "compare", indices: [a,b] };
    if (a >= 0 || b >= 0) return clarify;
  }

  const subject = text.replace(/^(?:(?:imi place|aleg|selecteaza|merg pe|vreau|prefer|arata-mi|i like|i prefer|show me|choose|select|open|let's go with) )/, "");
  const index = /^(?:vreau|show me) \d+$/.test(text) ? -1 : indexOf(subject);
  if (index >= 0) return index < count ? { kind: "choose", index } : clarify;
  const combined = subject.match(/^(.+?) (?:dar |but |si |and )?((?:pastreaza|keep|schimba|inlocuieste|replace|swap|change)\b.+)$/);
  if (combined && indexOf(combined[1]) >= 0) {
    const card = data.opportunities[indexOf(combined[1])];
    return card ? replacement(combined[2], card, meta) ?? clarify : clarify;
  }
  if (/^(?:imi place|aleg|selecteaza|prefer|i like|choose|select|open)?\s*(?:the )?(?:varianta|optiunea|rezultatul|option|result)\b/.test(text)) return clarify;

  const idea = /^(?:acum |now )?(?:(?:fa-mi|da-mi|vreau|propune-mi|fa|give me|create|make|suggest|find|show me) )?(?:(?:o )?idee(?: de proiect)?|un concept|un pitch|(?:an? )?(?:project )?(?:idea|concept|pitch)|proiecte|projects) (?:cu|pentru|with|for) (cei doi|cele doua|cei trei|cele trei|ei|ele|acestia|grupul acesta|them|these two|these three|this group|both of them)$/;
  const reference = text.match(idea)?.[1];
  if (reference) return {
    kind: /\b(?:proiecte|projects)\b/.test(text) ? "projects" : "ideas",
    count: /doi|doua|two|both/.test(reference) ? 2 : /trei|three/.test(reference) ? 3 : undefined,
  };

  return replacement(text, selected, meta);
}

// Offer only cards on which the entire edit can be applied. Nothing is
// ranked until the user taps a choice and Ask verifies the snapshot.
export function replacementChoices(input: string, data: Answer, meta: Meta) {
  return data.opportunities.flatMap(card => {
    const command = followUp(input, data, card, meta);
    if (command?.kind !== "replace" || command.card !== card) return [];
    const query = replaceMember(data, card, command.id, command);
    return query ? [{ card, query }] : [];
  });
}

function replacement(text: string, selected: Opportunity | null, meta: Meta): FollowUp | null {
  if (!/^(?:pastreaza|keep|schimba|inlocuieste|replace|swap|change)\b/.test(text)) return null;
  if (/^(?:pastreaza|keep|schimba|change) (?:doar |only |the )?(?:filtrele|filters|scorul|profilul|profile|goal|obiectivul|perioada|dates|bugetul|budget|formatul|format|criteriile|criteria)\b/.test(text)) return null;
  if (/^(?:pastreaza|keep) (?:doar|numai|only)\b/.test(text) &&
      !/\b(?:primul|prima|al doilea|a doua|first|second|third|replace|swap|inlocuieste|schimba)\b/.test(text)) return null;
  if (!selected || selected.members.length < 2) return clarify;
  const members = displayedMembers(selected);
  const resolve = (s: string) => {
    const name = s.replace(/^(?:pe |the |out )/, "").replace(/ (?:cu altcineva|with someone else)$/, "");
    const exact = members.filter((m) => plain(m.name) === name);
    if (exact.length) return exact.length === 1 ? exact[0] : undefined;
    // A result number refers to a card, never to a member on that card.
    if (/\b(?:varianta|optiunea|rezultatul|perechea|grupul|option|result|pair|group)\b/.test(name)) return;
    return members[indexOf(name.replace(/ (?:nume|name)$/, ""))];
  };
  const withoutOthers = / (?:si |and )?(?:exclude the other results|exclude (?:the )?others shown|exclude si restul listei)$/;
  const excludeShown = withoutOthers.test(text);
  const parts = text.replace(withoutOthers, "").split(/ (?:si |and |dar |but )?(?:fara|exclude|without|excluding|no|evita|avoid) /);
  if (parts.length > 2) return clarify;
  const request = parts[0].match(/^(?:(?:pastreaza|keep)(?:-l|-o)? (.+?) (?:si |and |dar |but )?)?(?:schimba|inlocuieste|replace|swap|change)(?:-l|-o)? (?:(?:doar|numai|only) )?(.+)$/);
  if (!request) return clarify;
  // “Keep the rest” restates the default. Check explicit names and
  // ordinals on either side of the change against the same selection.
  const targets = request[2].split(/ (?:si |and |dar |but )?(?:pastreaza|keep)(?:-l|-o)? /);
  const leaving = resolve(targets[0]);
  if (!leaving) return clarify;
  for (const reference of [request[1], ...targets.slice(1)]) {
    if (!reference || /^(?:restul|pe ceilalti|pe celelalte|the rest|everyone else|the others)$/.test(reference)) continue;
    const keep = resolve(reference);
    if (!keep || keep.id === leaving.id) return clarify;
  }
  let requirement: Condition | undefined;
  if (parts[1]) {
    const skillName = (s: string) => plain(s).replace(/[- ]/g, "").replace(/^(?:comediade)?standup$/, "standupcomedy");
    const skills = meta.skills.filter((s) => [s.nameRo, s.nameEn].some((n) => skillName(n) === skillName(parts[1])));
    if (skills.length !== 1) return clarify;
    requirement = { not: { field: "skillIds", value: skills[0].id } };
  }
  return { kind: "replace", card: selected, id: leaving.id, requirement, excludeShown };
}
