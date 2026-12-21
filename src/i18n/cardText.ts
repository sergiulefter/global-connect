/*
  Every line of text on an answer (docs/02-ui/design-system.md, "Text of an
  answer"). Components print these lines as they are: they never join
  Project titles, names or Roles themselves. A line names at most one
  Project, by its short name, and "+n" stands for the rest. Full titles are
  in the detail panel.
*/
import { pairEvidence } from "@/engine/pairEvidence";
import { displayedMembers } from "@/components/displayedMembers";
import type { Facts, IdeaFormat, Opportunity, ProjectCredit, ProjectFacts, Reason } from "@/shared/opportunity";
import { metLabel, type Labels } from "@/components/condition-labels";
import type { Condition } from "@/shared/condition";
import type { ProjectFactRequest, Query } from "@/shared/query";
import type { MessageKey } from "./messages";
import { reasonSentence, riskSentence, type Names } from "./sentences";
import { cutTitle } from "./titles";
import { translate } from "./translate";

/** The longest line of an answer. */
export const LINE_MAX = 110;

type Params = Record<string, string | number>;
const write = (n: Names, key: MessageKey, params?: Params) => translate(n.lang, key, params);

/** 24 → "24 de" in Romanian, where a noun follows a number from 20 up. */
export function countOf(count: number, n: Names): string {
  const rest = count % 100;
  return n.lang === "ro" && count !== 0 && (rest === 0 || rest >= 20) ? `${count} de` : String(count);
}

const plus = (line: string, more: number) => (more > 0 ? `${line} +${more}` : line);
const year = (date: string) => date.slice(0, 4);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const roleWord = (role: string, n: Names) => n.enumLabel("role", role).toLowerCase();

/** The first values, then "+n". */
export function shortList(items: readonly string[], n: Names, max = 2): string {
  return items.length <= max + 1 ? n.list([...items]) : plus(items.slice(0, max).join(", "), items.length - max);
}

/** The headline of an Opportunity in one string: the Project, or its people. */
export function opportunityName(o: Pick<Opportunity, "project" | "assignments"> & { members: { id: string; name: string }[] }, n: Names): string {
  if (o.project) return n.title(o.project.id).short;
  return n.list(displayedMembers(o).map((member) => member.name));
}

/** The members in the order of the question, each with one word: the Role here, else the Talent type. */
export function memberWords(o: Opportunity, n: Names): { member: Opportunity["members"][number]; word: string }[] {
  return displayedMembers(o).map((member) => {
    const role = o.assignments?.find((a) => a.talentId === member.id)?.role;
    return { member, word: role ? capital(roleWord(role, n)) : n.enumLabel("talentType", member.type) };
  });
}

/** The Roles still possible for the members, when the answer does not assign them. */
export function fitsLine(o: Opportunity, n: Names): string | null {
  if (o.assignments || o.capacityWarning === "unmatched") return null;
  const words = (roles: readonly string[]) => shortList(roles.map((r) => roleWord(r, n)), n);
  const per = o.memberFitsRoles ?? [];
  const same = per.every((m) => m.roles.join() === per[0].roles.join());
  if (same || o.project) return o.fitsRoles.length ? write(n, "card.fits", { roles: words(o.fitsRoles) }) : null;
  const able = per.filter((m) => m.roles.length);
  if (!able.length) return null;
  const oneList = able.every((m) => m.roles.join() === able[0].roles.join());
  return write(n, "card.fitsWho", {
    names: n.list(able.map((m) => n.talent(m.talentId))),
    roles: words(oneList ? able[0].roles : [...new Set(able.flatMap((m) => m.roles))]),
  });
}

const isExperience = (r: Reason): r is Extract<Reason, { component: "experience" }> => r.component === "experience";

/** The other end of a path: the Anchor, or someone already in the Project. */
const outsider = (id: string, n: Names, project: boolean) =>
  project ? write(n, "card.why.fromProject", { name: n.talent(id) }) : n.talent(id);

function workedTogether(o: Opportunity, n: Names, project: boolean): string | null {
  const paths = o.connectionPaths.filter((p) => p.distance === 1 && p.projectIds.length > 0);
  const path = paths[0];
  if (!path) return null;
  const more = new Set(paths.flatMap((p) => p.projectIds)).size - 1;
  const title = n.title(path.projectIds[0]).short;
  const ids = o.members.map((m) => m.id);
  const inside = ids.includes(path.fromId) && ids.includes(path.toId);
  if (inside) {
    return plus(ids.length === 2
      ? write(n, "card.why.together", { project: title })
      : write(n, "card.why.pair", { names: n.list([n.talent(path.fromId), n.talent(path.toId)]), project: title }), more);
  }
  const member = ids.includes(path.fromId) ? path.fromId : path.toId;
  const name = outsider(member === path.fromId ? path.toId : path.fromId, n, project);
  return plus(ids.length === 1 && !o.project
    ? write(n, "card.why.workedWith", { name, project: title })
    : write(n, "card.why.memberWorkedWith", { member: n.talent(member), name, project: title }), more);
}

function sharedCollaborator(o: Opportunity, n: Names, project: boolean): string | null {
  const path = o.connectionPaths.find((p) => p.distance === 2 && p.viaTalentId && p.projectIds.length > 0);
  if (!path) return null;
  const ids = o.members.map((m) => m.id);
  const member = ids.includes(path.fromId) ? path.fromId : path.toId;
  const other = member === path.fromId ? path.toId : path.fromId;
  const params = {
    via: n.talent(path.viaTalentId!), member: n.talent(member),
    name: ids.includes(other) ? n.talent(other) : outsider(other, n, project),
    // The half the reader cannot guess: where the collaborator met the other person.
    project: n.title(path.projectIds[member === path.fromId ? path.projectIds.length - 1 : 0]).short,
  };
  return write(n, ids.length === 1 && !o.project ? "card.why.through" : "card.why.memberShared", params);
}

function experience(o: Opportunity, n: Names): string | null {
  const reason = o.reasons.find(isExperience);
  const examples = reason?.applicable && reason.params.projectType ? reason.params.examples ?? [] : [];
  if (!examples.length) return null;
  const kind = write(n, `card.kind.${reason!.params.projectType!}`);
  const project = n.title(examples[0].projectId).short;
  const more = new Set(examples.map((e) => e.projectId)).size - 1;
  const who = [...new Set(examples.map((e) => e.talentId))];
  if (o.members.length === 1) return plus(write(n, "card.why.experience", { kind, project }), more);
  return plus(who.length === o.members.length
    ? write(n, who.length === 2 ? "card.why.bothExperience" : "card.why.allExperience", { kind, project })
    : write(n, who.length === 1 ? "card.why.oneExperience" : "card.why.someExperience", { kind, project, names: n.list(who.map(n.talent)) }), more);
}

/** For a line that would be too long: "Costel (Constantin Bojog)" → "Costel". */
const shortNames = (n: Names): Names => ({ ...n, talent: (id) => n.talent(id).replace(/\s*\([^)]*\)$/, "") });
/** If it still is, the name of the Project gives way, not the people. */
const shortTitles = (n: Names, over: number): Names => ({ ...n, title: (id) => {
  const parts = n.title(id);
  return { ...parts, short: cutTitle(parts.short, Math.max(12, parts.short.length - over)) };
} });

/** Writes a line, shorter only when it would pass LINE_MAX. */
function within(line: (names: Names) => string | null, n: Names): string | null {
  const full = line(n);
  if (!full || full.length <= LINE_MAX) return full;
  const short = line(shortNames(n))!;
  return short.length <= LINE_MAX ? short : line(shortTitles(shortNames(n), short.length - LINE_MAX));
}

/** Every reason a card can give, the strongest first (screens/ask.md, "Why this one"). */
function reasons(o: Opportunity, n: Names, project: boolean): string[] {
  if (o.project) {
    // On a Project the link to its people comes first, what the members did together last.
    const inside = (id: string) => o.members.some((m) => m.id === id);
    const links = { ...o, connectionPaths: o.connectionPaths.filter((p) => !(inside(p.fromId) && inside(p.toId))) };
    return [within((names) => workedTogether(links, names, true), n),
      within((names) => sharedCollaborator(links, names, true), n), within((names) => experience(o, names), n),
      within((names) => workedTogether(o, names, true), n)].filter((line) => !!line) as string[];
  }
  // Beside one person, a shared collaborator sets a result apart more than the kind of work.
  const rest = o.members.length === 1 ? [sharedCollaborator, experience] : [experience, sharedCollaborator];
  return [workedTogether, ...rest].flatMap((reason) => within((names) => reason(o, names, project), n) ?? []);
}

/** "What to check": places that do not fit the group, then the Risks. */
function checks(o: Opportunity, n: Names): string[] {
  const lines: string[] = [];
  if (o.capacityWarning && o.capacityWarning !== "unknown") lines.push(write(n, `capacity.short.${o.capacityWarning}`));
  for (const risk of o.risks) {
    if (risk.code === "reach_gap") continue;
    if (risk.code !== "recent_collaboration") {
      lines.push(riskSentence(risk, n));
      continue;
    }
    const ids = o.members.map((m) => m.id);
    const outside = risk.params.talentIds.filter((id) => !ids.includes(id));
    lines.push(ids.length === 1 && outside.length && !o.project
      ? write(n, "card.check.recentWith", { names: n.list(outside.map(n.talent)) })
      : ids.length === 2 && !outside.length && !o.project
        ? write(n, "card.check.recent")
        : write(n, "card.check.recentNames", { names: n.list(risk.params.talentIds.map(n.talent)) }));
  }
  return lines;
}

/** Who meets each condition of the question, one line per condition. */
function met(o: Opportunity, query: Query, labels: Labels): string[] {
  const n = labels.names;
  const line = (ids: readonly string[], condition: Condition) => ids.length
    ? within((names) => write(n, "card.met", { names: n.list(ids.map(names.talent)), text: metLabel(condition, { ...labels, names }) }), n) : null;
  const rows = [
    ...query.positions.map((condition, i) => o.positionTalentIds?.[i] ? line([o.positionTalentIds[i]], condition) : null),
    ...query.groupConditions.map((rule, i) => line(o.groupEvidence?.[i]?.talentIds ?? [], rule.condition)),
  ];
  // Too many parts for one line: the detail has them.
  return rows.filter((row) => row !== null && row.length <= LINE_MAX) as string[];
}

/** Without a Project to name: what else fits, from the same Reasons as the score. */
function otherFit(o: Opportunity, n: Names): string | null {
  const reason = o.reasons.find((r) => r.applicable && (r.component === "audience" || r.component === "genre") && r.params.sharedCount > 0);
  return reason ? reasonSentence(reason, o, n) : null;
}

export interface CardText {
  fits: string | null;
  met: string[];
  why: string | null;
  check: string | null;
}
export interface AnswerText {
  /** Sentences true of every card, said once above the list. */
  shared: string[];
  /** One entry per card, in the order of the list. */
  cards: CardText[];
}

/**
 * The sentences of a ranked list.
 * - Why: a sentence another card already says gives way to the next reason,
 *   so the list shows what sets the results apart.
 * - What every card would say is said once, above.
 */
export function answerText(list: readonly Opportunity[], query: Query, labels: Labels): AnswerText {
  const n = labels.names;
  const said = new Set<string>();
  const why = list.map((o) => {
    // From a Project, the people at the other end of a path are already in it.
    const lines = reasons(o, n, query.anchorType === "project" || !!o.project);
    const line = lines.find((text) => !said.has(text)) ?? lines[0] ?? null;
    if (line) said.add(line);
    return line;
  });
  const proof = list.map((o) => met(o, query, labels));
  const check = list.map((o) => checks(o, n));
  const several = list.length > 1;
  const common = several ? check[0].filter((line) => check.every((lines) => lines.includes(line))) : [];
  const onProjects = !!list[0]?.project;
  // The same possible Role on every card is the Role of the question.
  const fits = list.map((o) => fitsLine(o, n));
  const sameFit = several && fits.every((line) => line === fits[0]);
  // With room to explain, the short label becomes a sentence.
  const shared = common.map((line) => line === write(n, "capacity.short.alternatives") ? write(n, "capacity.alternatives") : line + ".");
  const other = list.map((o, i) => why[i] || proof[i].length ? null : otherFit(o, n));
  const noneNamed = several && !why.some(Boolean) && !proof.some((lines) => lines.length);
  const sameAudience = noneNamed && query.anchorType === "segment" && other.every(Boolean);
  if (sameAudience) shared.unshift(write(n, "card.allAudience"));
  else if (noneNamed) shared.unshift(write(n, onProjects ? "card.noneLinked" : "card.noneHasProject"));
  if (onProjects && list.every((o) => o.capacityWarning === "unknown")) shared.push(write(n, "capacity.unknownAll"));
  const fallback = noneNamed ? null : write(n, onProjects ? "card.noProjectLink" : "card.noProjectReason");
  return {
    shared,
    cards: list.map((_, i) => {
      const own = check[i].filter((line) => !common.includes(line));
      return {
        fits: sameFit ? null : fits[i],
        met: proof[i],
        why: why[i] ?? (proof[i].length || sameAudience ? null : other[i] ?? fallback),
        check: own.length ? plus(own[0], own.length - 1) : null,
      };
    }),
  };
}

/** The supporting credits of a factual Talent: how many and the latest one. */
export function factLine(fact: Facts[number], n: Names): string | null {
  const [latest] = fact.credits;
  if (!latest) return null;
  const params = { project: n.title(latest.projectId).short, role: creditRole(latest.role, latest.type, n).toLowerCase(), year: year(latest.startDate) };
  return fact.credits.length === 1
    ? write(n, "history.one", { ...params, role: capital(params.role) })
    : write(n, "history.several", { ...params, n: countOf(fact.credits.length, n) });
}

export function pairSummary(request: ProjectFactRequest, facts: ProjectFacts, n: Names) {
  const evidence = pairEvidence(request, facts);
  if (!evidence) return null;
  if (evidence.kind === "feature") {
    return write(n, "credits.pair.feature", { lead: n.talent(evidence.lead), featured: n.talent(evidence.featured) });
  }
  return write(n, `credits.pair.${evidence.kind}`);
}

/** A Role as a credit: "Artist principal" on a song, "Rol principal" in a film. */
export function creditRole(role: string, type: string, n: Names): string {
  if (role !== "lead") return n.enumLabel("role", role);
  return write(n, type === "film" || type === "video_series" ? "credits.leadRole" : "credits.leadArtist");
}

/** Who did what in a Project: people with the same Role share a line. */
export function roleLines(people: readonly { talentId: string; role: string }[], n: Names, type = ""): string[] {
  const groups = new Map<string, string[]>();
  for (const { talentId, role } of people) groups.set(role, [...groups.get(role) ?? [], n.talent(talentId)]);
  return [...groups].map(([role, names]) => `${type ? creditRole(role, type, n) : n.enumLabel("role", role)}: ${n.list(names)}`);
}

/** One credit in a list of Projects: name, label line, what the name leaves out. */
export function creditText(row: ProjectCredit, n: Names) {
  const { short, rest } = n.title(row.projectId);
  const [one, ...others] = row.participants;
  // With one person the heading of the list already says who.
  return { name: short, rest, roles: others.length ? roleLines(row.participants, n, row.type) : [creditRole(one.role, row.type, n)] };
}

/** On a Project: who would have which Role, or the Roles still possible. */
export function placementLine(o: Opportunity, n: Names): string | null {
  return o.assignments ? roleLines(o.assignments, n).join(", ") : fitsLine(o, n);
}

/** Why a format was chosen for an Idea: the count and the latest credit. */
export function formatLine(format: IdeaFormat | undefined, n: Names): string {
  if (!format) return write(n, "formats.fallback");
  const kind = format.lineup ? "lineups" : format.type === "video_series" ? "series" : "projects";
  const params = { project: n.title(format.projectId).short, year: year(format.startDate) };
  if (format.supporters) return write(n, "formats.group", { ...params, names: n.list(format.supporters.map((s) => n.talent(s.talentId))) });
  return format.count === 1
    ? write(n, "formats.one", params)
    : write(n, `formats.${kind}`, { ...params, n: countOf(format.count, n) });
}
