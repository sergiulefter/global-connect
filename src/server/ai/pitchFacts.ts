import { evidenceFor } from "../../engine/conditions";
import { indexData } from "../../engine/indexData";
import { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import type { Condition } from "../../shared/condition";
import type { PitchBody } from "../../shared/api";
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

export function pitchFacts(body: PitchBody, data: ActiveData, today: string): string {
  const { opportunity, query, language } = body;
  // For a partner search the credit that qualified this card can be older
  // than the pair's latest appearance. Reuse the Engine's exact role and date checks.
  const index = query.resultType === "people" && query.anchorType === "talent" && query.condition
    ? indexData(data, today) : undefined;
  const history = index?.history ?? projectHistory(data.projects, today);
  const qualifying = new Set(index ? evidenceFor(opportunity.members[0].id, query, index).credits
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

  const { individual, sharedWork } = pitchCredits(body, data, history, w, qualifying);
  // For a history search, put the evidence after the catalogue and the
  // connection path. Their latest title may fail the requested filter.
  const historyBrief = sharedWork.length > 0 && query.resultType === "people" &&
    (qualifying.size > 0 || query.collaboration === "worked_before");
  const credits = sharedWork.length ? [`Direct work together and credited roles:\n${sharedWork.join("\n")}`] : [];
  const members = opportunity.members.map(({ id }) => {
    const [head, ...lists] = profile(id);
    return [`- ${head}`, ...lists, `  selected projects: ${individual(id)}`].join("\n");
  });

  const anchor = (): string => {
    const { anchorType: type, anchorId: id } = query;
    if (type === null || id === null) return "none";
    // A Talent Anchor is half of the pairing: the model needs it as well as it needs the member.
    if (type === "talent") return `talent ${profile(id).join("\n")}`;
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
    .filter((p) => FORMAT_TYPES.has(p.type) && p.parentId === null)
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
    ...(opportunity.ideaType ? [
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
    "A festival or programme lineup only establishes shared billing. Never infer collaboration or familiarity from it.",
    `What speaks for the proposal, the strongest first:\n${reasons.strong.join("\n") || "none"}`,
    `What speaks less for it:\n${reasons.weak.join("\n") || "none"}`,
    `New audience:\n${brings.join("\n") || "none"}`,
    `Risks:\n${opportunity.risks.map((risk) => riskLine(risk, data, w, today)).join("\n") || "none"}`,
    ...(opportunity.ideaType ? [] : [`Formats that already exist in the catalogue, with who has been on them:\n${formats.join("\n") || "none"}`]),
    ...(historyBrief ? [
      "Use only the following credits as shared history for this brief. The connection path and catalogue are background. If you mention past work, use one of the titles below. Omit dates and claims about how recent it was.",
      ...credits,
    ] : []),
    ...(query.projectType === "song" || query.projectType === "music_video" ? [
      query.projectType === "song"
        ? "Pitch the song itself. Start with a concrete story or image for the hook. Describe exactly what changes between verse and chorus and who performs each part."
        : "Pitch the music video itself. Describe its opening shot and a specific visual reveal. Give each participant a distinct action.",
      "Use the credited roles as inspiration. Title the idea after its specific image. Skip discussion of audiences, genres, chemistry and the creative process.",
    ] : []),
    ...ideaDirection(opportunity, language, data),
    ...(opportunity.ideaType && query.additionalTalentIds.length ? [
      "The team selected exactly these participants. In three short sentences, name each participant and give them a distinct action. Use stage names without parenthetical aliases. Let one person's action trigger the next. Describe only what happens. No extra cast. Omit commentary about audience, potential reach, style and skills. Introduce the platform with the format at the start.",
      ...(language === "ro" ? ["Scrie și titlul și textul în română, în propoziții scurte și naturale. Evită jargonul și anglicismele. Arată ce face concret fiecare, fără să explici de ce a fost ales. Verifică acordurile gramaticale."] : []),
      ...(query.nonMusic ? ["The concept must be entirely outside music. No songs, singing, concerts or musical challenges. Choose a non-musical story or activity. Name a specific object, location and final discovery. Show how each participant uses the object and what changes because of it."] : []),
      ...(opportunity.ideaType === "video_series" ? ["Show the recurring premise through a specific example. Name the exact challenge or prop. What unexpected thing happens at the end of that episode?"] : []),
    ] : []),
    `Platforms the idea may name: ${mayName.length > 0 ? mayName.join(", ") : "none (write the idea without a platform)"}`,
  ].join("\n\n");
}

// Give the model a way to show the chosen medium through concrete actions.
// Keep the platform on the last line of the facts so revisions can replace it.
function ideaDirection(opportunity: PitchBody["opportunity"], language: PitchBody["language"], data: ActiveData) {
  const ro = language === "ro";
  let direction: string;
  switch (opportunity.ideaType) {
    case "live_show":
      direction = ro
        ? "Descrie un singur spectacol pe scenă. Pentru cântăreți, începe cu «Un concert». Descrie un moment precis, nu o listă de stiluri muzicale. Ce gest sau sunet neobișnuit deschide concertul? Cum îi răspunde celălalt artist? Ce revine la bis? Fără episoade, ateliere de compoziție sau concursuri."
        : "Pitch one stage performance. For singers start with a concert. Focus on one moment that requires both performers. What unexpected gesture or sound opens the concert? How does the other performer answer? What comes back for the encore? Avoid generic medleys, claims about hits or alternating sets. No episodes, songwriting workshops or contests.";
      break;
    case "music_video": {
      const actor = opportunity.members.find((m) =>
        data.talentSkills.some((s) => s.talentId === m.id && s.skillId === "skl_acting"));
      direction = actor
        ? `Build the video around ${actor.name}'s acting. Give this character a concrete goal. Show a physical action by each artist that changes the outcome. The last shot should change how we understand the opening. Tell it through actions we can see, without commentary.`
        : "Pitch a performance video. Let each performer introduce a distinctive movement or visual motif in time with the music. Show what they each do and how those actions create one unexpected final image.";
      direction += " Make the title name something we actually see. Choose a real location that fits the artists. Let the ending follow from their actions, without relying on stock props or optical illusions. Introduce the platform with the video in the opening sentence.";
      break;
    }
    case "song":
      direction = ro
        ? "Spune o poveste prin sunet. În strofă, artistul cântă despre o întâmplare precisă. Alege un detaliu din acea scenă care schimbă ritmul sau sensul refrenului. Ce înțelegem abia la refren? Fără indicații de filmare."
        : "Tell a story through sound. What exactly happened to the narrator in the verse? Use a detail from that scene to change the rhythm or meaning of the chorus. What do we only find out at the chorus? No video directions.";
      break;
    default: return [];
  }
  return [
    "Make the idea specific to these people through their documented abilities. Show their actions. Skip skill descriptions. Audience segments are editorial categories, never evidence of a following. Omit audience claims entirely. Leave production to producers. Do not assign an instrument without evidence. Follow the team's explicit revision requests over these creative suggestions.",
    direction,
    ro
      ? "Scrie în română simplă, în trei fraze scurte. Verifică fiecare cuvânt și acord. Alege un titlu concret. Include o platformă permisă pentru difuzare dacă există. Fără concluzii despre stil, energie, abilități sau public."
      : "Write three short sentences with a concrete title. Include one allowed distribution platform if available. Skip conclusions about style, energy, skills or audiences.",
  ];
}
