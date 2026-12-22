import type { Query, QueryInput } from "../../shared/query";
import { plain } from "./interpretEvidence";

const separateAppearances = /\b(?:separat|separately|episoade (?:diferite|separate)|(?:different|separate) episodes|nu (?:neaparat )?(?:in acelasi episod|impreuna|simultan)|not (?:necessarily )?(?:together|in the same episode|at the same time))\b/;

const relax = [
  /\b(?:fara (?:filtrul de |sa cerem )?(?:locuri|capacitate)|chiar (?:si )?daca nu (?:sunt|au) locuri)\b/,
  /\b(?:without requiring|don't require|do not require) (?:documented |confirmed )?(?:openings|slots|capacity)\b/,
  /\b(?:(?:ignore|drop|remove) (?:the )?capacity|include (?:projects with )?unknown capacity)\b/,
];
const requirePlaces = [
  /\b(?:acelasi episod|aceeasi (?:emisiune|editie|scena)|in acelasi timp|simultan|impreuna)\b/,
  /\b(?:same (?:episode|time|stage|session|lineup)|simultaneously|at once|together)\b/,
  /\b(?:locuri|roluri) (?:libere|disponibile|deschise|confirmate|documentate|listate)\b/,
  /\b(?:capacitate (?:confirmata|documentata)|loc(?:uri)? pentru (?:amandoi|ambele|ambii|toti|fiecare|doi|trei|[23]))\b/,
  /\b(?:documented|confirmed|available|listed|open|enough) (?:guest )?(?:roles?|openings?|places?|slots?|spots?|capacity|room)\b/,
  /\b(?:room|space|places?|slots?|spots?|openings?) for (?:both|all|everyone|each|two|three|[23])\b/,
  /\b(?:with|have|has) (?:an? )?(?:openings?|slots?|spots?)\b/,
];

function separateEditOnly(text: string) {
  const request = text.replace(/^(?:(?:in|si|dar|but|also) )+/, "")
    .replace(/(?:(?: are| is) (?:fine|ok)| (?:e|este|sunt) ok)?[.?!]*$/, "");
  return request.replace(separateAppearances, "") === "";
}

function requiresOpenings(text: string) {
  // A past collaboration is a history filter. A separate clause may
  // still ask the same people to share a future episode.
  const casting = text
    .replace(/\b(?:worked|collaborated|performed|appeared|sung|sang|played|lucrat|colaborat|cantat|aparut|jucat) (?:before )?(?:together|impreuna)\b/g, "")
    .replace(/\b(?:(?:appeared|been|were) (?:in|on) the same episode|(?:aparut|fost) in acelasi episod)\b/g, "");
  return requirePlaces.some(pattern => pattern.test(casting));
}

/** Explicit participation applies to the whole lineup, including a short
 * refinement where the Project and members only occur in the prior Query. */
export function projectParticipation(question: string, fields: QueryInput, previous?: Query) {
  if ((fields.intent ?? previous?.intent) === "facts") return;
  const text = plain(question);
  const separate = separateAppearances.test(text);
  // Separate guests for a Project are individual options. In the reverse
  // search the same edit must not replace the named cast with new people.
  if (separate && previous?.resultType === "projects" && previous.intent === "rank" &&
      (!fields.anchorId || fields.anchorId === previous.anchorId) && separateEditOnly(text)) {
    delete fields.resultType;
    delete fields.anchorType;
    delete fields.anchorId;
    delete fields.additionalTalentIds;
  }
  const anchor = fields.anchorType === undefined ? previous?.anchorType : fields.anchorType;
  const result = fields.resultType ?? previous?.resultType;
  if (anchor !== "project" && result !== "projects") return;
  if (separate || relax.some(pattern => pattern.test(text))) fields.simultaneous = false;
  else if (requiresOpenings(text)) fields.simultaneous = true;
  // Names, a headcount or a request for an existing Project alone do not
  // require confirmed openings. Omission lets refined() carry a previous
  // requirement and reset it when the Project context changes.
  else delete fields.simultaneous;
  if (anchor !== "project" || fields.positions?.length || fields.roleSlots?.length) return;
  if (/\b(?:trio|at least|at most|cel putin|cel mult|minimum|maximum|exactly|exact)\b/.test(text)) return;
  const guests = /\b(doi|trei|two|three|[23]) (?:invitati|guests)\b/.exec(text);
  if (guests && !/\b(?:optiuni|variante|options|alternatives|pairs|perechi)\b/.test(text)) {
    const size = ["trei", "three", "3"].includes(guests[1]) ? 3 : 2;
    if (!fields.roles?.length) fields.roles = ["guest"];
    if (separate) {
      fields.resultType = "people";
      fields.limit ??= size;
    } else {
      fields.resultType = "groups";
      fields.groupSize = size;
    }
  }
}
