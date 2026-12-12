# The Engine

Pure functions. Input: a valid Query (defaults filled), all Active Data, and
`today` (a date). Output: a ranked list of Opportunities. No AI, no
database, no clock.

## Words used in this file

- **Candidate**: a Talent that may appear in an Opportunity.
- **Target**: what a Candidate is compared with. Built in step 1.
- **Team**: the Talents already attached to the Anchor.
- **Compared pairs**: with Result Type `groups`, every pair of Talents in
  the group. With `people`, the Candidate paired with each Talent of the
  Team.
- **Not set**: a part of the Target that the Anchor does not provide. A
  part with nothing in it is also not set: a Talent Anchor with no Audience
  Segment, a Project that needs no Skill.
- **Check period**: the Query's period when set; otherwise the single day
  `today`.

## Step 1: the Target

Built once from the Anchor. "–" means not set.

| Target part | talent | project | brand | genre | segment |
|-------------|--------|---------|-------|-------|---------|
| genres      | its Genres | its Genres | – | that Genre | – |
| segments    | its Audience Segments | its Audience Segments | its Audience Segments | – | that Segment |
| platforms   | its Platforms | its Platforms | – | – | – |
| skills      | – | the Skills it needs | – | – | – |
| roles       | – | the Roles of its Open Roles | – | – | – |
| team        | the Talent | the Talents on the Project | – | – | – |
| brandId     | – | its Brand | the Brand | – | – |
| projectType | – | its type | `brand_campaign` | – | – |
| budget      | – | its Budget | – | – | – |

Then: when the Query has a `projectType`, it replaces the Target's; when
the Query has a `budget`, it replaces the Target's.

With no Anchor every part is not set, except `projectType` and `budget`
from the Query.

With Result Type `groups` the Target is used only for `projectType` and
`budget`. For every other part, each Talent of a compared pair is compared
with the other one, as if the other were a Talent Anchor.

## Step 2: Candidates

Start with all Talents. Remove, in this order:

1. a Talent Anchor (with `groups` it is added back in step 3), and the
   Talents on an Anchor Project; when the Anchor Project is a
   `video_series` whose `returning_guests` is false, also its past guests
   (`data-model.md`). They are not counted in `hidden` and do not join the
   Team;
2. Talents in `excludeTalentIds`;
3. External Talents when `includeExternal` is false;
4. Talents that fail `talentTypes`, `divisionIds`, `genreIds`,
   `audienceSegmentIds`, `skillIds`, `roles`, `platforms`, `energyLevels`
   or `communicationStyles`;
5. with a Genre Anchor, Talents without that Genre; with a Segment Anchor,
   Talents without that Audience Segment;
6. if the Query has a period, Talents with an unavailability that overlaps
   it (overlap: `start_date <= periodEnd` and `end_date >= periodStart`);
7. if the Target has a `brandId`, Talents with an Exclusivity that overlaps
   the check period and is held by a different Brand of the same Brand
   Category;
8. with `people`, Talents that have a Restriction with a Talent of the Team.

Count the Talents removed by rules 6, 7 and 8 and return the three counts as
`hidden` (`unavailable`, `exclusivity`, `restriction`).

If a Talent Anchor is itself unavailable in the period, return no
Opportunities and the warning `anchor_unavailable`. The three `hidden`
counts are then 0.

## Step 3: Opportunities

- `people`: one Opportunity per Candidate.
- `groups` with a Talent Anchor: the Anchor plus every combination of
  `groupSize - 1` Candidates.
- `groups` without an Anchor: every combination of `groupSize` Candidates.

Drop an Opportunity when:
1. any compared pair has a Restriction (`groups`);
2. `collaboration` is `never_worked` and any compared pair shares a Project;
3. `collaboration` is `worked_before` and no compared pair shares a Project;
4. `differentDivisions` is true and two members share a Division (`groups`).

With `people` and an empty Team, rules 2 and 3 do nothing.

## Step 4: score

Eight components, each a value between 0 and 1. With `groups`, compute each
value for every compared pair and take the mean. Then:

    points(component) = round half up (max points x value)
    Opportunity Score = sum of the eight points

| Component    | Max points |
|--------------|------------|
| `audience`   | 25 |
| `connection` | 20 |
| `skills`     | 15 |
| `roles`      | 15 |
| `genre`      | 10 |
| `experience` | 5  |
| `platform`   | 5  |
| `home`       | 5  |

A component marked **not applicable** below has value 0.5 and its Reason
carries `applicable: false`. With `groups`, a pair the component does not
apply to counts 0.5 in the mean, and the Reason carries `applicable: true`
when the component applies to at least one pair. With `groups`, `audience`,
`genre` and `platform` do not apply to a pair when either Talent of the
pair has none: no Audience Segment, no Genre, no Platform.

J(X, Y) means: size of the intersection divided by size of the union of two
sets; 0 when the union is empty. "The other side" is the Target, or the
other Talent of a compared pair.

**audience.** J over the Talent's Audience Segments and the other side's.
- other side's segments not set: not applicable
- goal `new_audience`: value = 1 - J
- goal `similar_audience`: value = J
- goal `balanced`: value = 1 - |2J - 1|
- the Talent has no Audience Segment: value = 0.5 and add Unknown
  `audience_missing` for that Talent
- a Talent Anchor with no Audience Segment (so not applicable): add
  Unknown `audience_missing` for the Anchor.

**connection.** Distance counts shared Projects only (strong links).
- `people` with an empty Team: not applicable
- `people`: use the smallest distance from the Candidate to any Talent of
  the Team
- distance 1 (they share a Project): value = 0.6
- distance 2 (no shared Project, but a third Talent shares a Project with
  each): value = 1.0
- otherwise: value = 0.2

**skills.** Target skills not set, or `groups`: not applicable. Otherwise
value = share of the Target's Skills that the Candidate has.

**roles.** Target roles not set, or `groups`: not applicable. Otherwise
value = 1 when the Candidate can play at least one of the Target's Roles,
else 0.

**genre.**
- other side's Genres not set: not applicable
- the Talent has no Genre: value = 0.5
- other side is a Talent: J = 0 gives 0.3; 0 < J < 1 gives 1.0; J = 1
  gives 0.6
- other side is not a Talent: value = share of the Target's Genres that the
  Candidate has.

**experience.** A Project with a Parent Project also counts as a Project
of the parent's type: a guest on an episode of a series has `video_series`
experience, an act at an edition of a festival has `festival` experience.
A child of the Anchor Project is treated as the Anchor Project and does
not count.
- Target `projectType` not set: not applicable
- `people`: value = 1 when the Candidate has at least one Project of that
  type other than the Anchor Project, else 0
- `groups`: the share of the pair (0, 0.5 or 1) that has at least one
  Project of that type.

**platform.**
- either side has no Platform, or the other side's Platforms are not set:
  not applicable
- they share at least one Platform: value = 1
- otherwise: value = 0.3

**home.** Always applicable.
- `people`: value = 1 when the Candidate is not External, else 0
- `groups`: the share of the pair (0, 0.5 or 1) that is not External.

Persona, Trend and Reach never change the score.

## Step 5: explanation data

For each Opportunity return:

**Reasons.** One per component, in the order of the table: `component`,
`points`, `maxPoints`, `applicable`, and `params` for the sentence
templates in `02-ui/i18n.md`:

| Component  | params |
|------------|--------|
| audience   | goal, sharedCount, totalCount (intersection and union; over the whole group with `groups`) |
| connection | directPairs, viaPairs, unconnectedPairs (with `people`: exactly one of them is 1, from the smallest distance) |
| skills     | matchedSkillIds, missingSkillIds |
| roles      | matchedRoles |
| genre      | sharedCount (Genres common to both sides; to all members with `groups`) |
| experience | projectType, withExperience, total (`total` is 1 with `people`) |
| platform   | sharedPlatforms (Platforms common to both sides; to all members with `groups`) |
| home       | internalCount, total |

The strongest Reason is the applicable one with the most points; ties go
to the order of the table.

**Fits Roles.** With `people`: `fitsRoles`, the same list as
`matchedRoles`. Empty when the Target has no roles.

**Connection Paths.** One per compared pair with `groups`. With `people`,
one path only: from the Candidate to the Team member at the smallest
distance; at distance 2, the one whose Talent in the middle has the
smallest circle; ties to the smallest id; none when the Team is empty.
Each path: `fromId`, `toId`, `distance` (1, 2 or null), `viaTalentId`
(distance 2 only), `projectIds`. For distance 2, if several Talents
qualify, choose the one with the smallest circle: the fewest Talents it
shares a Project with. A link through a Talent who has worked with half
the catalogue says little; the path shows the most telling introduction.
Ties go to the smallest id. `projectIds` holds the shared Project for distance 1, or one
Project per side for distance 2; when several exist, the most recent, ties
to the smallest id.

**Audience expansion.** With `groups`, for each member: the Audience
Segments it has that no other member has. With `people`: the Segments the
Candidate has that the Target does not; empty when the Target's segments
are not set.

**Risks.** They never change the score.

| Code | When | params |
|------|------|--------|
| `over_budget` | The Target has a budget and the sum of the Fees of the Opportunity's Talents, without a Talent Anchor, is larger. A missing Fee counts as 0. | talentIds, totalFee, budget |
| `brand_category_conflict` | The two Talents of a compared pair each have a `brand_campaign` Project with different Brands of the same Brand Category; or the Target has a `brandId` and the Candidate has a `brand_campaign` Project with a different Brand of the same Brand Category | talentIds, brandIds, categoryId. For a pair: both Talents and the Brands in conflict. For the Target case: the Candidate only, then the Target's Brand followed by the Candidate's conflicting Brands |
| `reach_gap` | For a compared pair: both Reach known and smaller / larger < 0.1 | talentIds |
| `recent_collaboration` | A compared pair shares a Project dated within 365 days before `today`: from `today` minus 365 days to `today`, both included. A Project dated after `today` does not count | talentIds, projectId |

Each Risk code appears at most once per compared pair (for `over_budget`,
once per Opportunity; for `brand_category_conflict`, once per compared pair
and Brand Category, and in the Target case once per Candidate and Brand
Category). When several Projects or Brands
qualify, `recent_collaboration` takes the most recent shared Project, ties
to the smallest id, and `brandIds` lists every Brand in conflict, sorted by
id.

**Unknowns.** `audience_missing` (params: talentId), at most once per
Talent, and only when `audience` needed that Talent's Audience Segments
(step 4); `fee_missing` (params: talentId) when the Target has a budget and
the Talent has no Fee, never for a Talent Anchor, whose Fee is not part of
the sum; `availability_not_checked` (no params) when the Query has no
period.

## Step 6: order and cut

Opportunity id: with `people`, the Candidate's id; with `groups`, the
member ids sorted ascending, joined with `+`.
Sort by score descending, then by the sum of the members' Reach descending
(an unknown Reach counts as 0), then by id ascending. Keep the first
`limit`. Reach decides only the order of Opportunities with the same score.

## Worked example 1: people for a Project (must be a unit test)

Query: `anchorType: project`, `anchorId: P0`, defaults (so `people`, goal
`similar_audience`). `today`: 2026-12-13.

| | Project P0 (Anchor) | Talent T1 (Candidate) |
|-|---------------------|-----------------------|
| Type | video_series | – |
| Genres | pop, comedy | pop, dance |
| Audience Segments | s1, s2 | s1, s2, s3 |
| Platforms | youtube | youtube, tiktok |
| Skills | needs k1, k2 | has k1 |
| Roles | Open Role guest x 2 | can play guest, featured |
| Talents / Projects | T3 as host | p1, a music_video dated 2026-06-01, with T3 |
| Budget / Fee | 5000 | 6000 |
| External | – | no |

| Component  | Working | Value | Points |
|------------|---------|-------|--------|
| audience   | J = 2/3, goal similar | 0.667 | round(16.67) = 17 |
| connection | shares p1 with T3, distance 1 | 0.6 | 12 |
| skills     | 1 of 2 | 0.5 | round(7.5) = 8 |
| roles      | can play guest | 1 | 15 |
| genre      | 1 of the Project's 2 Genres | 0.5 | 5 |
| experience | no other video_series, no child of one | 0 | 0 |
| platform   | shares youtube | 1 | 5 |
| home       | not External | 1 | 5 |

Opportunity Score = 67. Fits Roles: guest. Connection Path: distance 1,
project p1. Audience expansion: T1 brings s3. Risks: `over_budget`
(6000 > 5000), `recent_collaboration` (T1, T3, p1). Unknowns:
`availability_not_checked`.

## Worked example 2: a group (must be a unit test)

Query: no Anchor, defaults (so `groups`, `groupSize` 2), except
`goal: new_audience`. `today`: 2026-12-13.

| | U1 | U2 | U3 |
|-|----|----|----|
| Audience Segments | s1, s2 | s2, s3, s4 | (none needed) |
| Genres | pop, dance | pop, hiphop | |
| Platforms | youtube | youtube, tiktok | |
| External | no | no | |
| Projects | q1 (with U3), 2024 | q2 (with U3), 2024 | q1, q2 |

For the pair U1 + U2:

| Component  | Working | Value | Points |
|------------|---------|-------|--------|
| audience   | J = 1/4; 1 - 0.25 | 0.75 | round(18.75) = 19 |
| connection | no shared Project; U3 links both | 1.0 | 20 |
| skills     | not applicable | 0.5 | round(7.5) = 8 |
| roles      | not applicable | 0.5 | round(7.5) = 8 |
| genre      | J = 1/3 | 1.0 | 10 |
| experience | not applicable (no projectType) | 0.5 | round(2.5) = 3 |
| platform   | share youtube | 1 | 5 |
| home       | both not External | 1 | 5 |

Opportunity Score = 78. Connection Path: distance 2, via U3, projects q1 and
q2. Audience expansion: U1 brings s1; U2 brings s3, s4. Risks: none.
Unknowns: `availability_not_checked`.

## Done means

1. Both worked examples pass as unit tests with exactly these numbers.
2. Unit tests exist for: each column of the Target table, each removal rule
   of step 2 and the `hidden` counts, each drop rule of step 3, each branch
   of each component, each Risk, each Unknown, a group of 3, the tie order,
   `anchor_unavailable`.
3. Running the Engine twice with the same input gives identical output.
4. With 60 Talents and `groupSize` 3 without an Anchor it returns in under
   300 ms on a laptop.
