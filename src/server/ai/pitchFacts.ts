import { asksForAnother } from "../../shared/pitchConstraints";
import { fixedVideo, videoBrief } from "./pitchVideo";
import { unavailableSeries } from "./pitchSeries";
import { evidenceFor } from "../../engine/conditions";
import { indexData } from "../../engine/indexData";
import { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import type { Condition } from "../../shared/condition";
import type { PitchBody } from "../../shared/api";
import { ideaDirection, historyDirection, songDirection } from "./pitchDirection";
import { pitchCredits } from "./pitchCredits";
import { ideaPlatformNames } from "./pitchPlatforms";
import { isGroupForProject, reasonLines, riskLine } from "./pitchReasons";
import { PitchRefusal, isPlanned, pitchWords } from "./pitchWords";

// What the model is told about one Opportunity (docs/01-architecture/ai.md,
// Job 3): exactly the input the docs list, as lines of text. Names come from
// Active Data, never from the request, and no Fee, Budget, Reach or bio is
// among them: the model cannot repeat what it was never given.

export { PitchRefusal };

/** Project types that are a format of their own: what a new idea must not repeat. */
const FORMAT_TYPES = new Set(["video_series", "live_show", "festival", "film"]);
/** Characters of a format's description the model is told. */
const FORMAT_DESCRIPTION = 70;
/** Names of the people already on a format the model is told. */
const FORMAT_PEOPLE = 6;

export function pitchFacts(body: PitchBody, data: ActiveData, today: string, blocked = unavailableSeries(body, data, today)): string {
  if (fixedVideo(body)) return videoBrief(body, data, today);
  const { opportunity, query, language } = body;
  // For a partner search the credit that qualified this card can be older
  // than the pair's latest appearance. Reuse the Engine's exact role and date checks.
  const index = query.condition
    ? indexData(data, today) : undefined;
  const history = index?.history ?? projectHistory(data.projects, today);
  const qualifying = new Set(index && query.resultType === "people" && query.anchorType === "talent" ? evidenceFor(opportunity.members[0].id, query, index).credits
    .filter((c) => c.collaborators.some((other) => other.talentId === query.anchorId))
    .map((c) => c.projectId) : []);
  const groups = query.resultType === "groups";
  const w = pitchWords(data, language);
  const linked = <T>(rows: T[], talentId: string, of: (row: T) => { talentId: string; id: string }) =>
    rows.map(of).filter((row) => row.talentId === talentId).map((row) => row.id);
  const platforms = (rows: { platform: string }[]) => w.listed(rows.map((row) => w.word("platform", row.platform)));

  // Only mandatory attributes are safe to describe as an assignment.
  function requirements(node: Condition): (string | null)[] {
    if ("and" in node) return node.and.flatMap(requirements);
    if (!("field" in node)) return [];
    switch (node.field) {
      case "roles": return [w.word("role", node.value)];
      case "skillIds": return [w.skill(node.value)];
      case "genreIds": return [w.genre(node.value)];
      case "platforms": return [w.word("platform", node.value)];
      default: return [];
    }
  }

  /** A Talent as the model sees one: the first line, then one line per list. */
  const profile = (id: string): [head: string, ...lists: string[]] => {
    const talent = w.talent(id);
    const division = w.record(data.divisions, "Division", talent.divisionId).name;
    return [
      `${talent.name}: ${w.word("talentType", talent.type)}; division ${division}; ${talent.isExternal ? "external, not signed to the group" : "signed to the group"}`,
      `  genres: ${w.listed(linked(data.talentGenres, id, (r) => ({ talentId: r.talentId, id: r.genreId })).map(w.genre))}`,
      `  audience segments: ${w.listed(linked(data.talentAudiences, id, (r) => ({ talentId: r.talentId, id: r.segmentId })).map(w.segment))}`,
      `  platforms: ${platforms(data.talentPlatforms.filter((l) => l.talentId === id))}`,
      `  skills: ${w.listed(linked(data.talentSkills, id, (r) => ({ talentId: r.talentId, id: r.skillId })).map(w.skill))}`,
      `  persona: ${w.listed([w.word("energyLevel", talent.energyLevel), w.word("energyType", talent.energyType), w.word("communicationStyle", talent.communicationStyle)])}`,
    ];
  };

  const { individual, sharedWork, performanceBrief } = pitchCredits(body, data, history, w, qualifying);
  // For a history search, put the evidence after the catalogue and the
  // connection path. Their latest title may fail the requested filter.
  const historyBrief = sharedWork.length > 0 && query.resultType === "people" &&
    (qualifying.size > 0 || query.collaboration === "worked_before");
  const credits = sharedWork.length ? [`Direct work together and credited roles:\n${sharedWork.join("\n")}`] : [];
  const editing = body.revise && !asksForAnother(body.revise.request);
  const direction = historyBrief ? historyDirection(body, performanceBrief, today) : [];
  const members = opportunity.members.map(({ id }) => {
    const [head, ...lists] = profile(id);
    const ids = index ? new Set(evidenceFor(id, query, index).credits.map((c) => c.projectId)) : undefined;
    return [`- ${head}`, ...lists, `  selected projects: ${individual(id, ids)}`].join("\n");
  });

  const anchor = (): string => {
    const { anchorType: type, anchorId: id } = query;
    if (type === null || id === null) return "none";
    // A Talent Anchor is half of the pairing: the model needs it as well as it needs the member.
    if (type === "talent") {
      const own = opportunity.members.some((m) => m.id === id) ? "" : `\n  selected projects: ${individual(id)}`;
      return `talent ${profile(id).join("\n")}${own}`;
    }
    if (type === "brand") return `brand ${w.record(data.brands, "Brand", id).name}`;
    if (type === "genre") return `genre ${w.genre(id)}`;
    if (type === "segment") return `audience segment ${w.segment(id)}`;
    const project = w.record(data.projects, "Project", id);
    const openRoles = data.projectRoles.filter((r) => r.projectId === id).map((r) => `${w.word("role", r.role)} x ${r.count}`);
    return [
      `project "${project.title}", of type ${w.word("projectType", project.type)}`,
      `  description: ${project.description ?? "none"}`,
      `  open roles: ${w.listed(openRoles)}`,
      `  platforms: ${platforms(data.projectPlatforms.filter((l) => l.projectId === id))}`,
    ].join("\n");
  };
  const singleGuest = query.anchorType === "project" && opportunity.members.length === 1 &&
    query.roles.length === 1 && query.roles[0] === "guest" &&
    data.projects.some(project => project.id === query.anchorId && project.type === "video_series");
  const mayName = ideaPlatformNames(body, data);
  const roleWords = (roles: readonly string[]) => w.listed(roles.map((role) => w.word("role", role)));
  // A group for a Project Anchor has Fits Roles per member: one who cannot play an Open Role is said so.
  const fits =
    opportunity.memberFitsRoles === undefined
      ? roleWords(opportunity.fitsRoles)
      : opportunity.memberFitsRoles.map((item) => `${w.talent(item.talentId).name}: ${roleWords(item.roles)}`).join("; ");
  const resultType = !groups
    ? "people (one person for the Anchor)"
    : isGroupForProject(body)
      ? "groups (the members would join the Anchor project together)"
      : "groups (the members would work together)";

  const brings = opportunity.audienceExpansion
    .filter((item) => item.segmentIds.length > 0)
    .map((item) => `- ${w.talent(item.talentId).name} brings: ${w.listed(item.segmentIds.map(w.segment))}`);
  const reasons = reasonLines(body, data, w, today);

  // The formats the catalogue already has, with who has been on each: the
  // idea may place the members in one they have not been on, or be a new
  // one. Series, shows, festivals and films, not their episodes or editions;
  // the description is cut to its first words.
  const formats = data.projects
    .filter((p) => FORMAT_TYPES.has(p.type) && p.parentId === null && !blocked.has(p.id))
    .map((p) => {
      const about = (p.description ?? "").replace(/\s+/g, " ").trim();
      const short = about.length > FORMAT_DESCRIPTION ? `${about.slice(0, FORMAT_DESCRIPTION).replace(/\s\S*$/, "")}…` : about;
      const parts = new Set([p.id, ...history.descendants(p.id)]);
      const onIt = [...new Set(data.projectTalents.filter((l) => parts.has(l.projectId) && history.realized(l.projectId)).map((l) => w.talent(l.talentId).name))];
      const shown = onIt.length > FORMAT_PEOPLE ? `${onIt.slice(0, FORMAT_PEOPLE).join(", ")} and others` : onIt.join(", ");
      const kind = `${w.word("projectType", p.type)}${isPlanned(p, today) ? ", proposed, not made yet" : ""}`;
      return `- "${p.title}" (${kind})${short ? `: ${short}` : ""}${shown ? ` People already on it: ${shown}.` : ""}`;
    });

  return [
    `Language to write in: ${language === "ro" ? "Romanian" : "English"}`,
    `Today: ${today}`,
    `Result type: ${resultType}`,
    `Goal of the search: ${w.word("goal", query.goal)}`,
    `Planned project type: ${w.word("projectType", query.projectType) ?? "not given"}`,
    ...(editing ? ["Revise the existing concept in the requested format. Preserve the cast and respect the allowed platforms."] : opportunity.ideaType ? [
      "NEW CONCEPT ONLY. Use exactly the planned project type and all listed members. Invent an original format. Never place them in an existing show, including on revision.",
    ] : []),
    `Anchor: ${anchor()}`,
    `Members:\n${members.join("\n")}`,
    ...(historyBrief ? [] : credits),
    ...(opportunity.capacityWarning === "unknown"
      ? ["Capacity is unknown. Describe a possible idea only. Never claim there are openings."] : []),
    `Fits roles: ${fits}`,
    ...(opportunity.assignments ?? []).map(({ talentId, role }) => `Required role for ${w.talent(talentId).name}: ${w.word("role", role)}`),
    ...(opportunity.positionTalentIds ?? []).flatMap((id, i) => {
      const criteria = requirements(query.positions[i]);
      return criteria.length ? [`Required for ${w.talent(id).name}: ${w.listed(criteria)}`] : [];
    }),
    "Format rosters cover the entire series. Only a shared individual episode establishes co-appearance.",
    ...(blocked.size && !opportunity.ideaType ? [
      "Use only the formats still listed as destinations or invent an original one. Never send a guest back to a show mentioned only in past credits or connection paths.",
    ] : []),
    "A festival or programme lineup only establishes shared billing. Never infer collaboration or familiarity from it.",
    `What speaks for the proposal, the strongest first:\n${reasons.strong.join("\n") || "none"}`,
    `What speaks less for it:\n${reasons.weak.join("\n") || "none"}`,
    `New audience:\n${brings.join("\n") || "none"}`,
    `Risks:\n${opportunity.risks.map((risk) => riskLine(risk, data, w, today)).join("\n") || "none"}`,
    ...(opportunity.ideaType ? [] : [`Formats that already exist in the catalogue, with who has been on them:\n${formats.join("\n") || "none"}`]),
    ...(historyBrief ? [
      "Use only the following credits as shared history for this brief. The connection path and catalogue are background. If you mention past work, use one of the titles below. Omit dates and claims about how recent it was.",
      ...credits,
      ...direction,
    ] : []),
    ...(opportunity.pairEvidence ? [
      "Start the proposal in the present. The following credits establish roles only. Never invent an old demo, unused verse, unfinished song or prior private session. Use full stage names. No claims of hits or success.",
    ] : []),
    ...(opportunity.pairEvidence ?? []).flatMap(({ kind, credits, period }) => {
      const window = period ? [
        period.from && "from " + period.from, period.to && "through " + period.to,
      ].filter(Boolean).join(" ") : "";
      return credits.length
        ? credits.map(({ projectId, participants, startDate, throughDate, type }) => {
          const dates = throughDate ? startDate + " through " + throughDate : startDate;
          const scope = type === "video_series" ? ", series credit only, no specific episode established" : "";
          const roles = participants.map(({ talentId, role }) => w.talent(talentId).name + " (" + w.word("role", role) + ")");
          return `Shared ${kind} credit: "${w.record(data.projects, "Project", projectId).title}" — ${roles.join(", ")}${period ? " (" + dates + scope + ")" : ""}`;
        })
        : [`No shared ${kind} credit in the catalogue${window ? " " + window : ""}. Never claim a first-ever collaboration.`];
    }),
    ...(query.projectType === "song" || query.projectType === "music_video" ? [
      query.projectType === "song"
        ? "Pitch the song itself. Start with a specific object or phrase in the lyrics. Give each performer a different line or sound and show how the chorus transforms it. Name the allowed platform only as the release destination. Do not describe a video, shoot, camera, clip or episode."
        : "Pitch the music video itself. Describe its opening shot and a specific visual reveal. Give each participant a distinct action.",
      "Use the credited roles as inspiration. Title the idea after its specific image. Skip discussion of audiences, genres, chemistry and the creative process.",
    ] : []),
    ...(editing ? [] : ideaDirection(opportunity, language, data)),
    ...(!opportunity.ideaType && !direction.length ? [
      language === "ro"
        ? "Scrie natural, în trei propoziții scurte. Începe cu formatul și platforma permisă, dacă există. Alege un gest precis pentru fiecare participant. Arată ce se întâmplă la final. Evită jargonul și explicațiile despre calități sau public. Verifică acordurile."
        : "Use three short sentences. Open with the format and one allowed platform if available. Give each participant a concrete action. Show the ending. Skip jargon, skill lists and audience claims.",
    ] : []),
    ...(singleGuest ? [
      language === "ro"
        ? "O singură persoană vine în emisiune. Spune pe nume cine face fiecare gest. Când gazdele reacționează, folosește din nou numele de scenă dacă pronumele ar fi ambiguu."
        : "Use the stage name or 'the guest' for the single guest. Avoid gendered pronouns and possessives. Show what the guest does and how the hosts react.",
    ] : []),
    ...(opportunity.ideaType && query.additionalTalentIds.length ? [
      "The team selected exactly these participants. In three short sentences, name each participant and give them a distinct action. Use stage names without parenthetical aliases. Let one person's action trigger the next. Describe only what happens. No extra cast. Omit commentary about audience, potential reach, style and skills. Introduce the platform with the format at the start.",
      ...(language === "ro" ? ["Scrie și titlul și textul în română, în propoziții scurte și naturale. Evită jargonul și anglicismele. Arată ce face concret fiecare, fără să explici de ce a fost ales. Verifică acordurile gramaticale."] : []),
      ...(query.nonMusic ? ["The concept must be entirely outside music. No songs, singing, concerts or musical challenges. Choose a non-musical story or activity. Name a specific object, location and final discovery. Show how each participant uses the object and what changes because of it."] : []),
    ] : []),
    ...songDirection(body),
    ...(opportunity.pairEvidence ? [
      "Use one action inspired by each participant's actual credited role. Never present an individual example as shared history. Give the idea a short, idiomatic title naming a specific object from the story.",
    ] : []),
    ...(language === "en" && opportunity.pairEvidence ? ["Write both the title and text in English. Keep the original stage names and credited titles."] : []),
    `Platforms the idea may name: ${mayName.length > 0 ? mayName.join(", ") : "none (write the idea without a platform)"}`,
  ].join("\n\n");
}
