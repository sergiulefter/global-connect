# The Query

The single object that describes a search. Interpret produces it, the
filters edit it, the Engine consumes it. There is no other way to search.

## Fields

| Field               | Type                | Default    | Meaning |
|---------------------|---------------------|------------|---------|
| anchorType          | `talent`, `project`, `brand`, `genre`, `segment` or null | null | The kind of Anchor. |
| anchorId            | id or null          | null       | The Anchor. An id of the kind named by `anchorType`. |
| resultType          | `people`, `groups`, `projects`, `ideas` | see below  | What one Opportunity is. |
| groupSize           | 2 or 3              | 2          | Number of Talents in a group. Used by `groups` and `ideas`. |
| periodStart         | date or null        | null       | Start of the period of the collaboration. |
| periodEnd           | date or null        | null       | End of the period. |
| goal                | `new_audience`, `similar_audience`, `balanced` | see below | What the audience part of the score rewards. |
| collaboration       | `never_worked`, `worked_before`, `any` | `any` | Past collaboration. |
| differentDivisions  | boolean             | false      | All Talents of a group must be in different Divisions. Used by `groups` and `ideas`. |
| includeExternal     | boolean             | true       | False removes External Talents. |
| talentTypes         | list of TalentType  | empty      | Empty means all. |
| divisionIds         | list of division ids| empty      | Empty means all. |
| genreIds            | list of genre ids   | empty      | Talent must have at least one. Empty means no rule. |
| audienceSegmentIds  | list of segment ids | empty      | Talent must have at least one. Empty means no rule. |
| skillIds            | list of skill ids   | empty      | Talent must have every one. Empty means no rule. |
| roles               | list of Role        | empty      | Talent must be able to play at least one. Empty means no rule. |
| platforms           | list of Platform    | empty      | Talent must have at least one. Empty means no rule. |
| energyLevels        | list of EnergyLevel | empty      | Empty means all. |
| communicationStyles | list of CommunicationStyle | empty | Empty means all. |
| projectType         | ProjectType or null | null       | The kind of project planned. |
| budget              | non-negative integer or null     | null       | Money available. Replaces the Anchor Project's Budget when set. |
| additionalTalentIds | list of talent ids | empty | Up to two more fixed Talents for `projects` or `ideas`. |
| excludeTalentIds    | list of talent ids  | empty      | Never included. |
| limit               | 1 to 10             | 10         | Maximum number of results. |

## Defaults that depend on the Anchor

| Field        | Default |
|--------------|---------|
| `resultType` | `projects` for Project facts, `people` for Talent facts or with an Anchor, otherwise `groups` |
| `goal`       | `similar_audience` when `anchorType` is `project`, `brand` or `segment`, or for `projects`. Otherwise `balanced` |

## Rules

1. `anchorType` and `anchorId` are both null or both set.
2. People may be requested without an Anchor. Facts have no Anchor. Use people for Talent facts and projects for projectFacts.
3. `resultType: groups` is allowed when `anchorType` is null, `talent` or
   `project`. With a Talent Anchor, every group includes it. With a Project
   Anchor, a group is 2 or 3 Talents proposed together for the Project.
4. `periodStart` and `periodEnd` are both null or both set, and start is not
   after end.
5. The list filters apply to every Talent except a Talent Anchor (unless it is the Candidate in `projects`).
6. A Talent Anchor may not be in `excludeTalentIds`.
7. Every id must exist in Active Data.
8. A Query that breaks a rule is rejected with error `invalid_request`.
9. Missing fields are filled with the defaults before validation. When the
   Anchor changes, `resultType` and `goal` are set again to their defaults.

## In the interface

Always visible: the Anchor (one searchable select over all five kinds),
`resultType` with `groupSize` (one control), `goal`, and, for `groups`
only, `differentDivisions` (placement in `02-ui/screens/ask.md`).
Behind "Filters": every other field except `limit`, which has no
control.

One sentence above the answer describes the Query. A field that differs from
its default and is not in the sentence is shown as a Filter Chip, at most 2.
The others are behind "Applied filters ({n})", which opens the Filters panel.
The Anchor has no chip while the Anchor select shows it.

## Examples

"Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?" asked on
13 December 2026:

    anchorType: project
    anchorId: prj_a_fost_o_gluma
    resultType: people
    periodStart: 2027-01-01
    periodEnd: 2027-01-31
    goal: similar_audience
    roles: [guest]
    (all other fields default)

"Cu cine ar trebui să colaboreze TALENT_A ca să ajungă la un public nou?":

    anchorType: talent
    anchorId: tal_a
    resultType: people
    goal: new_audience
    (all other fields default)

"Find three people from different divisions for a video series, who have
never worked together":

    resultType: groups
    groupSize: 3
    differentDivisions: true
    collaboration: never_worked
    projectType: video_series
    goal: balanced
    (all other fields default)

## Done means

- One Zod schema for the Query exists in `src/shared/` and is the only
  definition used by the Interface, the API and the Engine.
- One function fills the defaults, including the two that depend on the
  Anchor. The three examples above are unit tests of it.
- Each of rules 1 to 7 has a unit test.

## Historical and contextual fields

- `intent` is `rank` by default, or `facts` for all qualifying Talents or recorded Projects. For facts express the subject through filters. No casting period, budget, collaboration or team constraints apply.
- `connectionPreference` defaults to `auto`. Ranked searches may choose `discovery`, `balanced` or `proven` to change only the connection component. Keep the collaboration filter and audience goal independent. Facts require `auto`.
- `profile` defaults to `auto`. Overrides are baseline, music, entertainment or marketing.
- `groupConditions` defaults to []. For ranked groups and ideas each entry contains an operator (`at_least`, `at_most` or `exactly`), an integer count from zero to the number of open positions, and a condition using the existing single-Talent syntax. Up to eight rules apply together. Count each proposed Candidate once per rule. A Talent Anchor occupies one place in groupSize and never satisfies a rule. One member may meet several rules. The Project team is outside the proposed group. Ordinary filters still apply to every Candidate. Use positions for distinct assignments.
- Apply these tests before ranking. A minimum needs enough confirmed members. For a maximum include every unknown as a possible qualifying member. Equality needs a known count with no unknowns. Unavailable campaign history pauses the search even for zero. Show the qualifying and unknown Talents for each rule. These conditions do not award points.
- `positions` defaults to []. Each entry is one condition with the full profile, exclusion, history and Boolean syntax. Fill each entry with a different Candidate. Unspecified places are open to any remaining eligible Candidate. Only ranked groups and ideas accept positions. Their number cannot exceed groupSize minus one for a Talent Anchor, or groupSize otherwise.
- `roleSlots` defaults to [] and is shorthand for positions containing only Roles. Use a single list per Query. When adding a requirement to a Role, keep the Role and that requirement in the same position. Existing roles still filters each Candidate.
- `unverified` is a list of excerpts from the question. Any entry pauses results until resolved or cleared.
- `condition` defaults to null. Combine a field/value test or history test using and/or arrays or unary not, up to 6 levels and 64 nodes. Apply alongside ordinary filters. Profile fields use the list field names and a single value.
- In an `and` group, different positive Project experiences (Project Types, named Projects or credited Roles) require separate Projects by default. Use `sameProject: true` on the group to require a common Project. The adventure reality competition Skill also requires a competition credit in such a combination. Other profile filters, exclusions and independent Boolean alternatives retain their own meaning.
- A history test with type `video_series` includes real episode appearances under a series. A series counts once. Type `episode` requires an actual episode.
- History accepts optional `countBy: "collaborators"` only with `link: "direct"` and without `withTalentId`. Apply min and max to distinct other Talents. Omit countBy to count Projects.

- A history test can specify projectId with scope self, descendants or tree, types, roles, brandId, withTalentId, their Roles, status, link kind, inclusive from/to dates and min/max distinct Project counts. Minimum defaults to one, or zero with a maximum alone. Set max to zero for absence, both bounds to the same value for equality. All conditions on a credit apply to one Project. Only documented history supports a negative answer. For Project campaign history, check for a realized campaign within the requested tree scope, dates, status and Brand.

An out-of-scope request never becomes an executable search. The API uses
a paused Query for compatibility. It must not be installed as the current Query.

## Project capacity

`simultaneous` defaults to false. Allow it only for ranked people or groups
with a Project Anchor, or for Projects for named Talents. When true, require
a documented opening for every member of each result at the same time.
A limit of ten individuals still means ten separate alternatives.
Reset the switch when leaving the Project context.

## Projects for a Talent

For the credits of one recording use factual `projects` with `projectFacts`
of kind `recording`, a required projectId and optionally a single talentId
to highlight. No dates, partner or other filters apply.

For other factual `projects`, provide `projectFacts` with talentId and kind (projects,
songs, videos, episodes, films, festivals or relationship). Optional withTalentId
selects a distinct second Talent. Relationship requires both Talents and uses
the full catalogue. Other kinds allow inclusive from/to dates and an optional
projectId for a Project and its descendants. Episodes can specify guestOnly.
Films can specify castOnly to require a cast Role for each named Talent.
Use it for explicit appearances and acting. A general list of film work
includes all credited Roles.
Keep these requests separate from Talent criteria and casting filters.

Ranked `projects` requires a Talent Anchor. Default goal is
`similar_audience`, as for a Project Anchor. No group constraints.
The Talent Anchor and zero to two additionalTalentIds are the complete
set of Candidates. All must be distinct, known and not excluded.
Candidate filters including
External and history apply to each member. Project Type narrows the Projects.
An explicit Role requires a corresponding Open Role for each Talent.
The number of fixed Talents determines the group size for scoring.

## Project Ideas

For a fixed pair or trio set additionalTalentIds and use the exact number
of names for groupSize. All members must be known, distinct and eligible.
There are no open positions, counts or Role slots. Apply common filters to
everyone. Optional ideaConstraints carry the initial Pitch requirements
(duration, features and platforms) for this group. Optional nonMusic limits
fixed ideas to video series, episodes and films with no musical performance.

`ideas` requires rank and a Talent Anchor. For one name use the same group size,
constraints, Role slots, goal and defaults as `groups` with a Talent Anchor.
Leave projectType null for an automatic format. An explicit format wins.

## Role-specific collaboration history

Ranked searches can set `pairHistory` to a list of distinct requirements.
Each has one kind (performance, production, direction, podcast or entertainment)
and one mode (worked_before or never_worked). Combine requirements with AND.
Compare the same pairs as the collaboration filter. Individual searches need
a Talent or Project Anchor. Project placements use the proposed members for
groups and the existing Team for a single Talent. Facts about named Talents
use the existing history condition with roles on both ends of a credit.

Each positive requirement needs at least one qualifying pair. Any qualifying
pair vetoes a negative requirement, including in trios. A new musical pairing
excludes shared lead or featured performances only. Other work can still score.

Each pair rule may have an independent `period` with an inclusive ISO date
`from`, `to` or both in chronological order. A positive rule can set
`period.only` to true to exclude shared credits of that kind outside the
period. Omitting the period checks all recorded history. These dates are
independent of the availability period and individual history filters.

A profile condition can use `gender` (female, male or non_binary), including
in a position or a counted rule. Missing values are unknown even under NOT.
The criterion is opt-in and has no effect on points.
