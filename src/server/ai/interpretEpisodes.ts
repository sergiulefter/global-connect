import { z } from "zod";
import { isCompilation } from "../../shared/appearance";
import type { ActiveData } from "../../shared/activeData";
import type { Role } from "../../shared/enums";
import type { QueryInput } from "../../shared/query";
import { seriesIn, words } from "./interpretSeries";

// Read catalogue titles, never numbers inside an id, a date or a guest's name.
const number = /(?:\b(?:(?:s|season |sezonul )(\d+)\s*)?(?:episod(?:ul|ului|e)?|ep)\s*(?:nr |number )?#?\s*|#\s*)(\d+)\b/;

const guest = /^(?:cine a fost invitata?|ce invitati|who (?:was|has been) a guest|which guests)\b/;
const host = /^(?:cine a (?:prezentat|moderat|gazduit|fost (?:co ?)?gazda(?: principala)?)|who (?:(?:has )?(?:co ?)?hosted|(?:was|has been) (?:the |a )?(?:main |primary |co ?)?host))\b/;
const participants = /^(?:cine (?:apare|a aparut|a fost|a participat)|who (?:appeared|participated|was))\b/;

function episodeRoles(text: string): Role[] | undefined {
  if (guest.test(text)) return ["guest"];
  if (host.test(text)) {
    if (/\b(?:(?:main|primary) host|gazda principala|prezentator principal)\b/.test(text)) return ["host"];
    if (/\b(?:co ?host(?:ed)?|co ?gazda)\b/.test(text)) return ["co_host"];
    return ["host", "co_host"];
  }
  if (!participants.test(text)) return;
  if (/\b(?:as a guest|ca invitat|in calitate de invitat)\b/.test(text)) return ["guest"];
  if (/\b(?:as (?:a )?host|ca gazda)\b/.test(text)) return ["host", "co_host"];
  return [];
}

export function numberedEpisode(question: string, data: ActiveData) {
  const text = words(question).replace(/\band\b/g, "si").replace(/\bs(\d+)e(\d+)\b/g, "s$1 ep $2");
  const marker = number.exec(text);
  if (!marker) return;
  const remaining = text.replace(marker[0], " ").replace(/\s+/g, " ").trim();
  const series = seriesIn(remaining, data);
  if (!series.length && !episodeRoles(text) && !/\b(?:episod(?:ul|ului|e)?|ep)\b/.test(text)) return;
  if (series.length > 1 || number.test(remaining)) return null;
  // A bare number can be unique. An unrecognised show must never turn
  // into a bare number just because one other show has that episode.
  if (!series.length) {
    const rest = remaining.replace(guest, "").replace(host, "").replace(participants, "").trim();
    if (!episodeRoles(text) || !/^(?:in|on|la|of|din)?$/.test(rest)) return null;
  }
  const [parent] = series;
  const matches = data.projects.filter((p) => {
    if (p.type !== "episode" || isCompilation(p) || (parent && p.parentId !== parent.id)) return false;
    const candidate = number.exec(words(p.title));
    return candidate && Number(candidate[2]) === Number(marker[2]) && (!marker[1] || Number(marker[1]) === Number(candidate[1]));
  });
  return matches.length === 1 ? { id: matches[0].id } : null;
}

// A Project list requires a Talent. Recover only the misplaced episode
// reference, never a request about a particular Talent or a date range.
const misplaced = z.strictObject({
  projectId: z.string(),
  kind: z.enum(["episodes", "projects"]).optional(),
  roles: z.array(z.enum(["guest", "host", "co_host"])).optional(),
  guestOnly: z.boolean().optional(),
  castOnly: z.literal(false).optional(),
});

export function episodeAnswer(answer: unknown, question: string, data: ActiveData): unknown {
  if (!answer || typeof answer !== "object" || !("projectFacts" in answer) || "condition" in answer) return answer;
  if (("mode" in answer && answer.mode === "refine") || ("intent" in answer && answer.intent !== "facts")) return answer;
  const { projectFacts, ...rest } = answer;
  const parsed = misplaced.safeParse(projectFacts);
  if (!parsed.success || !episodeRoles(words(question)) ||
      parsed.data.projectId !== numberedEpisode(question, data)?.id) return answer;
  return { intent: "facts", ...rest, condition: { history: { projectId: parsed.data.projectId } } };
}

export function episodeCreditRoles(question: string, fields: QueryInput, data: ActiveData) {
  if (fields.intent !== "facts" || !fields.condition) return;
  const text = words(question);
  const history = "history" in fields.condition ? fields.condition.history : undefined;
  // The model can keep the number but omit its unit. Recover only a
  // count explicitly attached to episodes, never a mixed-format list.
  if (history && !history.types && host.test(text) && /\b(?:episodes|episoade)$/.test(text) &&
      !/\b(?:and|or|si|sau|series|shows|emisiuni|seriale)\b/.test(text) &&
      (history.min !== undefined || history.max !== undefined)) {
    history.types = ["episode"];
  }
  const single = history?.types?.length === 1 && history.types[0] === "episode";
  if (single && history.withTalentId && /\b(?:same episode|acelasi episod)\b/.test(text) &&
      !/\b(?:finished|completed|active|ongoing|aired|incheiat\w*|finalizat\w*|activ\w*|difuzat\w*|in desfasurare)\b/.test(text)) {
    delete history.status;
  }
  const roles = episodeRoles(text);
  if (!roles) return;
  const episode = numberedEpisode(question, data);
  if (!episode) {
    // Limit this normalization to a single hosting criterion. Never
    // change the guest side of a query that names a particular host.
    if (single && host.test(text) && !history.withTalentId && (!history.roles || history.roles.every(r => r === "host" || r === "co_host"))) {
      history.roles = roles;
      if (fields.roles?.every(r => r === "host" || r === "co_host")) fields.roles = [];
    }
    return;
  }
  const conditions = "and" in fields.condition ? fields.condition.and : [fields.condition];
  const histories = conditions.flatMap(c => "history" in c && c.history.projectId === episode.id ? [c.history] : []);
  if (histories.length !== 1) return;
  const [h] = histories;
  if (roles.length) h.roles = roles;
  else if (h.roles?.every(role => ["guest", "host", "co_host"].includes(role))) delete h.roles;
  if (fields.roles?.every(role => ["guest", "host", "co_host"].includes(role))) fields.roles = [];
}

// A general ability to guest says nothing about the Role in a given episode.
export function episodeGuestRole(text: string, fields: QueryInput) {
  if (fields.intent !== "facts" || !fields.condition || !("history" in fields.condition)) return;
  if (!/^(?:ce invitati au (?:aparut|fost|participat)|which guests (?:have )?appeared)\b.*\b(?:episoade|episodes)\b/.test(text)) return;
  const h = fields.condition.history;
  if (h.types?.length !== 1 || h.types[0] !== "episode" || h.roles?.some((role) => role !== "guest")) return;
  h.roles = ["guest"];
  if (fields.roles?.length === 1 && fields.roles[0] === "guest") fields.roles = [];
}
