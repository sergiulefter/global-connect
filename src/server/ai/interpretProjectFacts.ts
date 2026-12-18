import { namedTalents } from "./interpretNames";
import type { ActiveData } from "../../shared/activeData";
import { fillQueryDefaults, type ProjectFactRequest as Request } from "../../shared/query";
import { refusal } from "./interpretScope";
import { resolveShow, words } from "./interpretSeries";

const kinds = {
  projects: ["proiecte", "proiectele", "projects", "colaborari", "collaborations"],
  songs: ["piese", "piesele", "melodii", "melodiile", "songs", "tracks"],
  videos: ["videoclipuri", "videoclipurile", "music videos", "videos"],
  episodes: ["episoade", "episoadele", "editii", "editiile", "episodes"],
  films: ["filme", "filmele", "movies", "films"],
  festivals: ["festivaluri", "festivalurile", "festivals"],
};
const terms = Object.entries(kinds).flatMap(([kind, names]) =>
  names.map((name) => ({ kind: kind as keyof typeof kinds, name })));

function period(text: string): { text: string; dates: Pick<Request, "from" | "to"> } {
  const range = /(?:^| )(?:intre|between) ((?:19|20)\d\d) (?:si|and) ((?:19|20)\d\d)$/.exec(text);
  if (range) return { text: text.slice(0, range.index), dates: { from: range[1] + "-01-01", to: range[2] + "-12-31" } };
  const date = /(?:^| )(in|din|since|dupa|after|inainte de|before) ((?:19|20)\d\d)$/.exec(text);
  if (!date) return { text, dates: {} };
  const year = Number(date[2]);
  const dates = /before|inainte/.test(date[1]) ? { to: (year - 1) + "-12-31" }
    : /dupa|after/.test(date[1]) ? { from: (year + 1) + "-01-01" }
    : { from: year + "-01-01", ...(date[1] === "in" && { to: year + "-12-31" }) };
  return { text: text.slice(0, date.index), dates };
}

function show(name: string, data: ActiveData) {
  const ids = resolveShow(name, data);
  if (ids.length) return ids;
  // Accept a shortened host name only for a unique credited host and show.
  if (name.length < 4) return [];
  const hosts = data.talents.filter((t) => words(t.name).endsWith(" " + name));
  return hosts.length === 1 ? resolveShow(words(hosts[0].name), data) : [];
}

function subjects(text: string, data: ActiveData) {
  const exact = (name: string) => namedTalents(name, data);
  const parts = text.split(/ (?:si|and|cu|with) /);
  if (parts.length > 2) return;
  const [a, b] = parts.map(exact);
  if (a.length !== 1 || (b && (b.length !== 1 || b[0].id === a[0].id))) return;
  return { talentId: a[0].id, ...(b && { withTalentId: b[0].id }) };
}

function answer(request: Request) {
  return { query: fillQueryDefaults({ intent: "facts", projectFacts: request }), warnings: [] };
}

// Require a complete reading. Leftover text may be an unknown participant,
// a missing constraint or a placement request for future work.
export function projectFactQuestion(question: string, data: ActiveData, previous?: Request) {
  const original = words(question);
  const relationship = /^(?:ce (?:legatura|relatie) (?:(?:exista |este |e )?intre|au)|(?:prin cine|cum) se cunosc|cine (?:ii|le) (?:leaga|conecteaza)|care (?:este|e) (?:legatura|relatia) dintre|what(?: s| is) the (?:connection|relationship) between|who connects|how (?:are|is)) (.+?)(?: connected| related)?$/.exec(original);
  if (relationship && (!original.startsWith("how ") || / (?:connected|related)$/.test(original))) {
    const ids = subjects(relationship[1], data);
    return ids?.withTalentId ? answer({ ...ids, kind: "relationship" }) : refusal(question, "clarify");
  }

  const { text, dates } = period(original);
  const invalid = dates.from && dates.to && dates.from > dates.to;
  if (previous && /^(?:doar|numai|only|just|si|and|dar|but|)$/.test(text) && Object.keys(dates).length) {
    if (invalid || previous.kind === "relationship") return refusal(question, "clarify");
    const { talentId, withTalentId, projectId, kind, guestOnly, castOnly } = previous;
    return answer({ talentId, withTalentId, projectId, kind, guestOnly, castOnly, ...dates });
  }
  const only = previous && terms.find(({ name }) => ["doar", "numai", "only", "just"].some((w) => text === w + " " + name));
  if (only && previous) {
    if (invalid || (previous.guestOnly && only.kind !== "episodes") || (previous.castOnly && only.kind !== "films")) return refusal(question, "clarify");
    const { talentId, withTalentId, projectId, guestOnly, castOnly, from, to } = previous;
    return answer({ talentId, withTalentId, projectId, guestOnly, castOnly, kind: only.kind,
      ...(Object.keys(dates).length ? dates : { from, to }) });
  }

  const joint = /^(?:au (?:colaborat|lucrat impreuna)|a colaborat) (.+)$/.exec(text)
    ?? /^(?:have|has|did) (.+?) (?:worked together|work together|collaborated|collaborate)(?: before)?$/.exec(text);
  if (joint) {
    const ids = subjects(joint[1], data);
    return !invalid && ids?.withTalentId ? answer({ ...ids, kind: "projects", ...dates }) : refusal(question, "clarify");
  }

  const count = /^(?:de cate ori|how many times) (.+)$/.exec(text);
  const general = /^what (?:has|have) (.+) been in$/.exec(text);
  const list = text.replace(/^(?:(?:in|la|pe) )?(?:(?:care (?:sunt|e)|ce|cate|which|what|how many|arata mi|listeaza|list|show me) (?:toate |all |the )?)/, "");
  const term = terms.find(({ name }) => list.startsWith(name + " "));
  if (!count && !general && (!term || list === text)) return;
  let kind: Request["kind"] = term?.kind ?? "projects";
  let rest = count?.[1] ?? general?.[1] ?? list.slice(term!.name.length).trim();
  if (/\b(?:potrivi|merge|ar putea|putem|poate|pot|recomanzi|recomanda|nou|noi|would|could|can|should|suit|fit|new|open)\b/.test(rest)) return;
  if (invalid) return refusal(question, "clarify");
  if (count && /\b(?:cantat|sung|sang|sing)\b/.test(rest)) kind = "songs";
  const castOnly = kind === "films" && /\b(?:aparut|apare|apar|jucat|interpretat|appear(?:ed)?|act(?:ed)?|star(?:red)?|been)\b/.test(rest);
  const guest = /\b(?:ca invitat[ai]?|invitat[ai]?|as (?:a )?guests?)\b/.test(rest);
  let projectId: string | undefined;
  const edition = /^(.+?) (?:in care|la care|where|did|has|have|featuring|with|cu) (.+)$/.exec(rest);
  if (edition && kind === "episodes") {
    const shows = show(edition[1].replace(/^(?:din|la|of|from) /, ""), data);
    if (shows.length === 1) {
      projectId = shows[0];
      rest = edition[2];
    }
  }

  rest = rest.replace(/^(?:(?:in care|la care|pe care) )?(?:a |au )?(?:facut|lucrat|aparut|apare|apar|lansat|cantat|colaborat|participat|fost|jucat|avut|interpretat) (?:impreuna |in comun )?/, "")
    .replace(/^(?:has|have|did|does|do|was|were|is|are|feature|features|featuring|cu|with|by|ale lui|lui) /, "")
    .replace(/^(?:ca )?invitat[ai]? /, "")
    .replace(/ (?:together|impreuna|in comun)$/, "")
    .replace(/ (?:worked on|work on|acted in|act in|starred in|star in|appeared in|appear in|appeared on|appear on|release|released|sang|sing|made|make|collaborated on|collaborate on|been in|appeared together in|appear together in|have in common|have)$/, "");
  const scope = /^(.+?) (?:la|din|in|on|at|appeared on|appear on|been on|been a guest on|guest on) (.+)$/.exec(rest);
  if (scope && !projectId) {
    const shows = show(scope[2], data);
    const festival = data.projects.filter((p) => (p.type === "festival" || p.type === "live_show") && words(p.title) === scope[2]);
    if (kind !== "projects" && kind !== "episodes") return refusal(question, "clarify");
    if (shows.length === 1 && !festival.length) {
      projectId = shows[0];
      kind = "episodes";
    } else if (festival.length === 1 && !shows.length && kind === "projects") {
      projectId = festival[0].id;
    } else return refusal(question, "clarify");
    rest = scope[1];
  }
  rest = rest.replace(/ (?:au? |has |have )?(?:colaborat|cantat|lucrat|aparut|worked|sung|sang|sing|collaborated) (cu|with) /, " $1 ");
  const ids = subjects(rest, data);
  if (!ids || (count && !projectId && !ids.withTalentId) || (guest && kind !== "episodes")) return refusal(question, "clarify");
  return answer({ ...ids, kind, projectId, ...dates, ...(guest && { guestOnly: true }), ...(castOnly && { castOnly: true }) });
}
