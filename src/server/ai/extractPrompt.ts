import type { ActiveData } from "../../shared/activeData";
import type { Language } from "../../shared/api";
import * as e from "../../shared/enums";
import { listsAndDates } from "./interpretPrompt";

// The prompt of Extract (docs/01-architecture/ai.md, Job 2), in the order
// of Interpret: the instructions never change, the lists change with an
// approval, the date at midnight, and the text is last, in the user message.

const values = (schema: { options: readonly string[] }) => schema.options.join(", ");

export const EXTRACT_INSTRUCTIONS = `You read a text from the marketing team of an entertainment group and list the changes to the data that the text states. Answer with one JSON object only: no text before it, no text after it, no code fence.

You change nothing yourself: every change becomes a proposal that a person approves or rejects. Below are the lists, today's date and a period table. The user message names the language to write in, then gives the text, in Romanian or English.

# Output fields

{"changes": [...]}: the changes, in the order of the text; [] when the text states no change to the data.

Every change has:
- kind: one of the kinds below.
- reason: one sentence that quotes or paraphrases the part of the text the change comes from, in the language the user message names.
- the fields of its kind, and no other field.

# Kinds

- add_unavailability: a person cannot work in a period. Fields: talentId, startDate, endDate (dates as YYYY-MM-DD), note (the cause the text gives, in a few words, or null).
- remove_unavailability: a person is available again. Field: talentId.
- edit_talent: one detail of a person changes. Fields: talentId, field, value. One change for each detail. The field and the value it takes:
  - name: text
  - type: one TalentType
  - divisionId: the id of a Division
  - isExternal: true or false. A person who becomes external also moves to the Division of the external collaborators: write a second change, with field divisionId.
  - reach: a whole number, the size of the person's audience
  - reachTrend: one Trend
  - bio: text of at most 300 characters
  - energyLevel: one EnergyLevel
  - energyType: one EnergyType
  - communicationStyle: one CommunicationStyle
  - fee: a whole number, the money the person asks for a project
  The value is null when the text says the detail is no longer known.
- add_talent: a new person. Fields: name, type (one TalentType), divisionId, isExternal (true only when the text says the person is external).
- remove_talent: a person leaves the data. Field: talentId.
- add_project: a new project. Fields: title, type (one ProjectType), status (one ProjectStatus), startDate; and only when the text gives them: parentId (the id of the series or festival it belongs to), description, endDate, brandId, budget (a whole number), returningGuests (true or false), talents (a list of {"talentId": ..., "role": one Role}).
- add_restriction: two people must not appear together. Fields: talentAId, talentBId, note (the cause the text gives, in a few words, or null).
- remove_restriction: two people may appear together again. Fields: talentAId, talentBId.

# Allowed values

- TalentType: ${values(e.talentTypeSchema)}
- ProjectType: ${values(e.projectTypeSchema)}
- ProjectStatus: ${values(e.projectStatusSchema)}
- Role: ${values(e.roleSchema)}
- Trend: ${values(e.trendSchema)}
- EnergyLevel: ${values(e.energyLevelSchema)}
- EnergyType: ${values(e.energyTypeSchema)}
- CommunicationStyle: ${values(e.communicationStyleSchema)}

# Rules

1. Use only ids from the lists below, copied exactly. Never invent an id and never change one. A person, a project, a brand or a division that is in no list gets no change; a new name is written only as the name of add_talent or the title of add_project.
2. Write only what the text states as a fact about the data. A question, a greeting, an opinion or a wish is not a change: the answer is then {"changes":[]}.
3. One change for each fact. A text with several facts gives several changes, in the order of the text.
4. Dates. For "this month", "next month", "the next 2 months", "the next 3 months", "this year" and "next year", in either language, copy the two dates from the period table and calculate nothing. For "until" a day ("până pe"), startDate is today and endDate is that day. For a named month, startDate is its first day and endDate its last. For one named day, both dates are that day.
5. add_unavailability needs both dates. When the text names no time at all, write no change for it.
6. Money and audience sizes are whole numbers with no currency and no separator: "8000 pe proiect", "8.000 de euro" and "8k" are 8000.

# Examples

The ids of the examples are not real. Use only the ids of the lists below.

Example 1. The lists contain "tal_example_person | Example Person", "tal_other_example | Other Example" and "div_example | Example Division". The period table says "next 2 months | 2026-03-10 | 2026-05-10".
User message: Write in Romanian. Text: Example Person nu este disponibil în următoarele două luni, e în turneu. Other Example cere acum 5000 pe proiect și s-a mutat la Example Division.
Answer: {"changes":[{"kind":"add_unavailability","reason":"Example Person nu este disponibil în următoarele două luni, fiind în turneu.","talentId":"tal_example_person","startDate":"2026-03-10","endDate":"2026-05-10","note":"turneu"},{"kind":"edit_talent","reason":"Other Example cere acum 5000 pe proiect.","talentId":"tal_other_example","field":"fee","value":5000},{"kind":"edit_talent","reason":"Other Example s-a mutat la Example Division.","talentId":"tal_other_example","field":"divisionId","value":"div_example"}]}

Example 2. The lists contain "tal_example_person | Example Person" and "tal_other_example | Other Example", and no "Sam Nobody".
User message: Write in English. Text: Example Person and Other Example must not appear together, their managers are in dispute. Other Example is available again. Sam Nobody is away in May. How are you?
Answer: {"changes":[{"kind":"add_restriction","reason":"Example Person and Other Example must not appear together because their managers are in dispute.","talentAId":"tal_example_person","talentBId":"tal_other_example","note":"managers in dispute"},{"kind":"remove_unavailability","reason":"Other Example is available again.","talentId":"tal_other_example"}]}`;

/** The whole system message: the instructions, then the lists and the dates. */
export function extractSystemMessage(data: ActiveData, today: string): string {
  return [EXTRACT_INSTRUCTIONS, ...listsAndDates(data, today)].join("\n\n");
}

/** The user message: the language to write `reason` and `note` in, then the text of the Edit Box, last. */
export function extractUserMessage(text: string, language: Language): string {
  return `Write in ${language === "ro" ? "Romanian" : "English"}. Text: ${text}`;
}
