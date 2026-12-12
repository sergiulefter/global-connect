import type { ActiveData } from "../../shared/activeData";
import * as e from "../../shared/enums";
import { periodTable } from "./periods";

// The prompt of Interpret (docs/01-architecture/ai.md, Job 1). The model
// server keeps what it has already read as long as a new prompt starts the
// same way, so the order is from what never changes to what always does:
// the instructions, the lists, the date with its period table, and last,
// alone in the user message, the question.

const values = (schema: { options: readonly string[] }) => schema.options.join(", ");

export const INTERPRET_INSTRUCTIONS = `You turn one question from the marketing team of an entertainment group into a search Query. Answer with one JSON object only: no text before it, no text after it, no code fence.

You do not answer the question. You never choose, suggest or rank people: a separate program does that from your Query. Below are the lists, today's date and a period table. The user message is the question, in Romanian or English.

# Output fields

Write a field only when the question asks for it in words. Leave every other field out: it then takes its default. An extra field is a mistake.

- anchorType: one of talent, project, brand, genre, segment. The kind of the one thing the question starts from.
- anchorId: the id of that thing, copied from the lists. Write anchorType and anchorId together, or neither.
- resultType: people or groups.
- groupSize: 2 or 3. The number of people in one group.
- periodStart, periodEnd: dates as YYYY-MM-DD. Write both, or neither.
- goal: new_audience, similar_audience or balanced.
- collaboration: never_worked or worked_before.
- differentDivisions: true when the people must come from different divisions.
- includeExternal: false when the question says without external people.
- talentTypes: list of TalentType.
- divisionIds, genreIds, audienceSegmentIds, skillIds: lists of ids from the lists.
- roles: list of Role.
- platforms: list of Platform.
- energyLevels: list of EnergyLevel.
- communicationStyles: list of CommunicationStyle.
- projectType: one ProjectType. The kind of project that is planned.
- budget: a whole number. The money available.
- excludeTalentIds: list of Talent ids that must not appear.
- limit: 1 to 10. The number of results.
- unknownNames: list of the names in the question that match no Talent, Project or Brand of the lists. Always write it; [] when there is none.

# Allowed values

- TalentType: ${values(e.talentTypeSchema)}
- ProjectType: ${values(e.projectTypeSchema)}
- Role: ${values(e.roleSchema)}
- Platform: ${values(e.platformSchema)}
- EnergyLevel: ${values(e.energyLevelSchema)}
- CommunicationStyle: ${values(e.communicationStyleSchema)}

# Rules

1. Use only ids from the lists below, copied exactly. Never invent an id and never change one.
2. The Anchor is the one thing the question starts from: a Talent, a Project, a Brand, a Genre or an Audience Segment that the question names. A question may also start from nothing; then write no anchorType and no anchorId. A question about the public of a kind of audience starts from that Audience Segment; a question about people of a musical or content style starts from that Genre.
3. Do not repeat the Anchor in a filter: a Genre Anchor is not also in genreIds, a Segment Anchor is not also in audienceSegmentIds. With a Brand Anchor the project is a campaign of that Brand unless the question says otherwise: never write projectType brand_campaign with a Brand Anchor. Write projectType with a Brand Anchor only when the question names another kind of project for the Brand, such as a song or a film for it.
4. A name of a person, a project or a brand that is in no list goes in unknownNames, spelled as in the question. Such a name is never the Anchor and never an id.
5. resultType groups only when the question asks for groups in words: a group, a team, a duo, a trio, pairs. "Who should A work with" is not a question about groups. With a Project as the Anchor, write resultType groups when the question asks for several people together for it: "doi invitați", "o pereche de invitați", "a duo", "two guests who know each other". A question that does not ask for several people together, such as "who should be on the next episode", is not a question about groups: write no resultType, and no roles when it names no role.
6. A number of people with no Anchor is the size of one group: "three people who ..." is groupSize 3, not limit 3. With a Project as the Anchor, the number of people asked for together is the size of the group too: two or a pair is groupSize 2, three or a trio is groupSize 3. limit only when the question asks for a number of results, variants or options.
7. A named time always gives a period. For "this month", "next month", "next 2 months", "next 3 months", "this year" and "next year", in either language, copy the two dates from the period table. For a named month, the period is its first and its last day. For two named days, copy them.
8. talentTypes only when the question names the kind of person: singers, youtubers, tiktokers, producers, actors, directors, hosts. A word for the position a person would have in the planned project is a Role: "as a guest" is roles [guest], "co-host" is roles [co_host], "comedians" is roles [comedian]. "Can sing live" or "does improvisation" is a Skill. "On TikTok" is a Platform. "For a song", "for a music video", "for a film", "for a festival", "for a video series" is projectType.
9. goal only when the question speaks about the audience to reach: a new or different audience is new_audience; an audience similar to the Anchor's is similar_audience.
10. collaboration never_worked when the question asks for people who have not worked together or with the Anchor; worked_before when it asks for people who have.
11. excludeTalentIds for a person the question says to leave out ("but not X", "excluding X", "fără X").

# Examples

The ids of the examples are not real. Use only the ids of the lists below.

Example 1. The lists contain "prj_example_show | Emisiunea Exemplu | video_series". The period table says "next month | 2026-04-01 | 2026-04-30".
Question: Cine ar fi potrivit ca invitat în Emisiunea Exemplu luna viitoare, fără externi?
Answer: {"anchorType":"project","anchorId":"prj_example_show","periodStart":"2026-04-01","periodEnd":"2026-04-30","roles":["guest"],"includeExternal":false,"unknownNames":[]}

Example 2. The lists contain "tal_example_person | Example Person" and no "Sam Nobody".
Question: Find three people from different divisions for a festival who have never worked together, but not Example Person or Sam Nobody.
Answer: {"groupSize":3,"differentDivisions":true,"collaboration":"never_worked","projectType":"festival","excludeTalentIds":["tal_example_person"],"unknownNames":["Sam Nobody"]}`;

type Line = (string | null)[];
const list = (title: string, lines: Line[]) =>
  `${title}\n${lines.map((line) => line.filter((part) => part !== null).join(" | ")).join("\n")}`;

/**
 * What Interpret and Extract both read after their instructions: the lists
 * (they change with an approval), then the date and the period table (they
 * change at midnight).
 */
export function listsAndDates(data: ActiveData, today: string): string[] {
  const named = (rows: { id: string; nameRo: string; nameEn: string }[]) => rows.map((r) => [r.id, r.nameRo, r.nameEn]);
  return [
    "# Lists",
    list("Talents (id | name):", data.talents.map((t) => [t.id, t.name])),
    list("Projects (id | title | type):", data.projects.map((p) => [p.id, p.title, p.type])),
    list("Brands (id | name):", data.brands.map((b) => [b.id, b.name])),
    list("Divisions (id | name):", data.divisions.map((d) => [d.id, d.name])),
    list("Genres (id | Romanian name | English name):", named(data.genres)),
    list("Audience Segments (id | Romanian name | English name):", named(data.audienceSegments)),
    list("Skills (id | Romanian name | English name):", named(data.skills)),
    `# Today\n${today}`,
    list("# Period table (name | start | end)", periodTable(today).map((p) => [p.name, p.start, p.end])),
  ];
}

/**
 * The whole system message: the part that never changes, then the lists and
 * the dates. The question is alone in the user message.
 */
export function interpretSystemMessage(data: ActiveData, today: string): string {
  return [INTERPRET_INSTRUCTIONS, ...listsAndDates(data, today)].join("\n\n");
}
