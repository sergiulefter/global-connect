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

## History and intent

Pause on unverified criteria. Talent facts evaluate profile and historical conditions over all Talents without casting exclusions, returning Talent ids and supporting dated credits. Order them by the number of credits that satisfy the question, descending, then by the date of the latest one, newest first (no credit last), then by name, then by id. Ranked searches apply the same predicates before eligibility. History uses finished and started active Projects. Periods overlap the documented interval up to today. Proposed and future work stays separate. Use direct credits only for collaboration, paths, recent work and pair scoring. Experience and past guest exclusions traverse descendants, omitting the entire Anchor subtree for experience. Group slots require a complete one-to-one assignment, taking the first valid assignment in Talent id order.

For Talent history, a video series appearance includes a credit on the
series or on an actual episode under it. Check dates, Roles and collaborators
on the credited Project. Show that credit as evidence. Count a series once
across its seasons and episodes. Episode questions require episode credits.
Compilations establish neither kind of experience.

When different kinds of experience are required together, find a distinct
Project for each required kind. A series and its own episodes cannot serve
as two different experiences. For an explicit same-Project request show
only evidence shared by the tests. Keep absence and upper bounds independent.
When adventure reality experience is combined with another Project experience,
require the Skill and a documented contestant credit (lead on a reviewed
competition season). The reviewed Sources cover America Express, Asia
Express and Fugiți de acasă. A producer, a title mentioning a competition
or a general entertainment Genre is insufficient. Standalone profile
filters still check the Skill alone.

Keep the complete archive for appearance searches and Talent history.
Explicit episode filters, episode experience and episode counts require
individual episodes. For repeated appearances across a series tree, omit
series summaries and compilations. A single guest credit still establishes
previous participation for presence, absence and Returning Guests.
A series guest is outside the permanent Team. Only the credited participants
in direct work count towards cast size, shared history and Pitch evidence.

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

`groups` with a Project Anchor is the exception: the Target is built and
used as for `people`, not reduced to `projectType` and `budget`. Each
member is compared with the Project as a Candidate is with `people`; the
members are compared with each other as with `groups`.

## Step 2: Candidates

Start with all Talents. Remove, in this order:

1. a Talent Anchor (with `groups` it is added back in step 3), and the
   Team of an Anchor Project; when the Anchor Project is a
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
8. with `people`, and with `groups` for a Project Anchor, Talents that have
   a Restriction with a Talent of the Team.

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
- `groups` with a Project Anchor: every combination of `groupSize`
  Candidates. The compared pairs are the pairs of members, as with every
  group; the Team is not part of them.

Drop an Opportunity when:
1. any compared pair has a Restriction (`groups`);
2. `collaboration` is `never_worked` and any compared pair shares a direct credit;
3. `collaboration` is `worked_before` and no compared pair shares a direct credit;
4. `differentDivisions` is true and two members share a Division (`groups`).

With `people` and an empty Team, rules 2 and 3 do nothing.

For groups and ideas, count and assign only Candidates joining the group. A Talent Anchor still takes one place and participates in the scores and pair checks. Evaluate each position independently per Candidate and require a confirmed result. Assign distinct Talents in position order, trying ids in ascending order and backtracking when needed. Apply all counts and positions before ranking. They award no points. Keep the assigned ids in position order even though members are sorted by id.

For an empty result report the number of Candidates satisfying each position individually after common filters. Distinguish an empty position, too few distinct Talents across positions, a small overall pool and incompatible group constraints. Suggest an edit without applying it. Missing campaign coverage and unavailability of the Anchor take precedence.

## Step 4: score

Choose a profile from the effective Project type or use a manual override.
In the component order below, music (song, music_video) uses 15/15/20/15/20/5/5/5,
entertainment (series, episode, film, festival, live show) 20/20/15/15/10/10/5/5,
marketing (Brand or campaign) 35/10/15/10/5/10/10/5.
Use the baseline table when unclear and for the worked examples. Normalize
the Project group connection formula against 20 before applying the profile.

Eight components, each a value between 0 and 1. With `groups`, compute each
value for every compared pair and take the mean. `groups` with a Project
Anchor is scored in its own way, written at the end of this step; until
there, `groups` means a group without an Anchor or with a Talent Anchor.
Then:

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

**connection.** Distance counts direct credits only (data-model.md rule 4).
- `people` with an empty Team: not applicable
- `people`: use the smallest distance from the Candidate to any Talent of
  the Team

A direct credit is distance 1. Distance 2 requires a common collaborator
and no direct credit. Use these fractions of the profile's connection points
for each applicable comparison, averaging group pairs before rounding.

| Connection preference | Direct | Common collaborator | Neither |
| --- | ---: | ---: | ---: |
| Discovery | 0.6 | 1 | 0.2 |
| Balanced | 0.8 | 0.8 | 0.2 |
| Proven chemistry | 1 | 0.6 | 0.2 |

Automatic uses Discovery except for groups cast for a specific Project,
which retain the shared Project calculation below. Explicit preferences
replace that calculation too. Evidence, eligibility and other components
stay the same. Past credits establish shared work only.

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

**`groups` with a Project Anchor.** Each member against the Project as with
`people`; the members against each other as with `groups`.
- `audience`, `skills`, `roles`, `genre`, `experience`, `platform`: the
  `people` value of each member against the Target, then the mean over the
  members. A member the component does not apply to (`platform`, when the
  member has no Platform) counts 0.5 in the mean, and the Reason carries
  `applicable: true` when the component applies to at least one member. A
  member with no Audience Segment counts 0.5 and gets the Unknown
  `audience_missing`, as with `people`.
- `home`: as `groups`, the share of the members that are not External.
- In Automatic, `connection` rewards evidence of working together when casting a group
  for a Project. Score each pair of members independently of the Team.
  No path earns 0 points and a common collaborator alone earns 4.
  A pair with shared Projects starts at 6 points. Add 6 for each shared
  Project with two or three credited Talents, or 1 for each with a larger
  cast, up to 20 points in total. Skip a shared Parent Project when the
  pair also shares a child of that Project. Each shared episode counts
  separately. As with experience, the Anchor Project and its children
  earn no additional points. A pair that has only appeared together on
  that show keeps the 6 points for a direct link. This avoids rewarding
  a repeat booking on the same show.
  Divide by 20 for the pair value, then take the mean across
  pairs before rounding. Distance and the collaboration filters stay the same.

A small cast gives stronger evidence of direct interaction than a large
ensemble. Credits cannot establish how close two Talents are in private.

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
| experience | projectType, withExperience, total (`total` is 1 with `people`), examples: for each member with experience, talentId and projectId of the most recent Project that counts and is not planned, ties to the smallest id; left out when there is none |
| platform   | sharedPlatforms (Platforms common to both sides; to all members with `groups`) |
| home       | internalCount, total |

With `groups` and a Project Anchor, the params of `audience`, `skills`,
`roles`, `genre` and `platform` hold what the Target has in common with at
least one member: `sharedCount` counts the Target's Audience Segments (for
`genre`, its Genres) that at least one member has; `totalCount` counts the
Audience Segments of the Target and of all the members together;
`sharedPlatforms`, `matchedSkillIds` and `matchedRoles` list the Target's
Platforms, Skills and Roles that at least one member has or can play;
`missingSkillIds` lists the Target's Skills that no member has. For
`experience`, `withExperience` counts the members whose `people` value is 1
and `total` is the number of members. `connection` and `home` are as with
`groups`.

The strongest Reason is the applicable one with the most points; ties go
to the order of the table.

**Fits Roles.** With `people`: `fitsRoles`, the same list as
`matchedRoles`. Empty when the Target has no roles. With `groups` and a
Project Anchor, Fits Roles are per member: `memberFitsRoles` has one item
per member, in member order, with `talentId` and `roles`, the Target's
Roles that member can play; `fitsRoles` is again the same list as
`matchedRoles`. No other Opportunity has `memberFitsRoles`.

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

With `groups` and a Project Anchor the card shows both how the members know
each other and their way in: first one path per pair of members, as with
`groups`; then, for each member in member order, its one path to the Team,
as with `people` (none when the Team is empty).

**Audience expansion.** With `groups`, for each member: the Audience
Segments it has that no other member has. With `people`: the Segments the
Candidate has that the Target does not; empty when the Target's segments
are not set. With `groups` and a Project Anchor, for each member: the
Segments it has that neither the Target nor another member has.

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

With `groups` and a Project Anchor: the pair Risks are checked for the
pairs of members, never for a member and a Talent of the Team; the Target
case of `brand_category_conflict` is checked for each member, in member
order; `over_budget` uses the sum of the members' Fees.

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

## Worked example 3: a pair for a Project (must be a unit test)

Query: `anchorType: project`, `anchorId: V0`, `resultType: groups`,
defaults (so `groupSize` 2, goal `similar_audience`). `today`: 2026-12-13.

| | Project V0 (Anchor) | Talent G1 | Talent G2 |
|-|---------------------|-----------|-----------|
| Type | video_series | – | – |
| Genres | comedy, pop | comedy | comedy, pop |
| Audience Segments | s1, s2 | s1, s2, s3 | s1 |
| Platforms | youtube | youtube, tiktok | tiktok |
| Skills | needs k1, k2 | has k1 | has k1, k2 |
| Roles | Open Role guest x 2 | can play guest | can play host |
| Talents / Projects | H as host | g1, a film dated 2025-03-01, with G2; h1, a music_video dated 2026-06-01, with H | g1; v9, another video_series |
| Budget / Fee | 5000 | 3000 | 2500 |
| External | – | no | yes |

For the pair G1 + G2:

| Component  | G1 | G2 | Mean | Points |
|------------|----|----|------|--------|
| audience   | J = 2/3 | J = 1/2 | 0.583 | round(14.58) = 15 |
| skills     | 1 of 2 | 2 of 2 | 0.75 | round(11.25) = 11 |
| roles      | can play guest: 1 | cannot: 0 | 0.5 | round(7.5) = 8 |
| genre      | 1 of 2 | 2 of 2 | 0.75 | round(7.5) = 8 |
| experience | no other video_series: 0 | v9: 1 | 0.5 | round(2.5) = 3 |
| platform   | shares youtube: 1 | shares none: 0.3 | 0.65 | round(3.25) = 3 |
| home       | not External | External | 0.5 | round(2.5) = 3 |

`connection`, between the members: G1 and G2 share g1, distance 1, value
0.6, 12 points.

Opportunity Score = 15 + 12 + 11 + 8 + 8 + 3 + 3 + 3 = 63. Reason params:
`audience` 2 of 3; `skills` matched k1 and k2, none missing; `roles` guest;
`genre` 2; `experience` 1 of 2; `platform` youtube; `home` 1 of 2. Fits
Roles: guest; per member, G1: guest, G2: none. Connection Paths: G1 to G2,
distance 1, project g1; then G1 to H, distance 1, project h1; then G2 to
H, distance 2, via G1, projects g1 and h1. Audience expansion: G1 brings
s3; G2 brings nothing. Risks: `over_budget` (5500 > 5000); no
`recent_collaboration`, because h1 links G1 with the Team, not with G2.
Unknowns: `availability_not_checked`.

## Done means

1. The three worked examples pass as unit tests with exactly these numbers.
2. Unit tests exist for: each column of the Target table, each removal rule
   of step 2 and the `hidden` counts, each drop rule of step 3, each branch
   of each component, each Risk, each Unknown, a group of 3, the tie order,
   `anchor_unavailable`.
3. Running the Engine twice with the same input gives identical output.
4. With 60 Talents and `groupSize` 3 without an Anchor it returns in under
   300 ms on a laptop.

For a distinct collaborator count, take the union of direct teammates across qualifying Projects and exclude the Talent. A maximum alone includes zero. Show the credited collaborators on each Project and the distinct total for a standalone count. A single Project may satisfy a minimum of several collaborators.

For campaign history scoped to a Project, require recorded campaign coverage in that scope. Otherwise return campaign_history_unavailable even under negation. A direct collaboration requires another credited Talent. A Talent cannot count as their own collaborator, including in an absence test.

For factual answers collect evidence only from branches that qualify, including positive evidence under negation. Equivalent conditions such as double negation and a positive test give the same supporting credits.

## Project capacity

Check each Opportunity independently. Open Role counts describe the places
in one lineup. Never subtract existing credits or spend places across cards.
For a Project Anchor, exploration keeps the normal ranking. Flag missing
counts as unknown. If the listed places cannot accommodate everyone, show
the group as alternatives only, or flag a single Talent without a compatible
opening. With simultaneous enabled, require a complete assignment before
the ranking cut. An empty list of Open Roles cannot establish capacity.

Use the same assignment for Projects for named Talents. Try distinct Talents
and available Roles in stable order, backtracking across both. Respect common
Roles, required Role slots and positive Role requirements within positions.
Other profile filters, including exclusions, still test the Talent. A member
without a specified position needs a place too. Keep the Score unchanged.
Report listed counts, shortfalls by requested Role and whether capacity
blocked an otherwise eligible result. For reverse searches report how many
Projects lack counts or compatible places.

## Projects for a Talent

For `projects`, take only Open Projects. Exclude an end date before today,
a Project outside an explicit inclusive period, and a different requested
Project Type. With an unavailable Talent in the requested period return
`anchor_unavailable`. For each remaining Project run steps 1–5 with it as
Project Anchor and only the fixed Talents as Candidates, before any cut.
For two or three, use the Project Anchor group rules and score the entire
group. Never return a subset or fill it with a substitute. When Open Roles
are listed, each member must fit a slot within the recorded counts. Use
Talent id order and backtrack if a flexible member blocks a specialist.
An unavailable member blocks the group. Count a hidden Project once,
using Exclusivity before Restriction if both apply.
Use the normal Project profile, period, team, Returning Guests, Restriction,
Exclusivity, collaboration, Budget override, over_budget Risk and missing
Fee rules. Counts in hidden count Projects. Require a compatible Open Role
if any are listed, and an intersection with explicitly requested Roles.
Without listed Roles allow exploratory fits only when no Role is requested
and simultaneous is off. Mark these fits as unknown.
Order by score descending then Project id ascending, then cut to limit.
The Opportunity id is the Project id. Do not write to Active Data.

## Project Ideas

For a fixed pair or trio evaluate only those ids as one group without an
Anchor. Include every member in filters, availability, pair checks and
budget. Return either one compatibility score with Reasons or no group.
Never replace a member. For automatic selection take the distinct credits
below for each Talent. Prefer direct over lineup-only evidence, then the
format supported by the most members in that tier. Break ties by the sum of
each person's share of eligible credits in that tier, then newest credit
and ascending type. Each person has equal weight regardless of order.
For nonMusic use only video series, episodes or film. Keep the same fallback.

For `ideas` an explicit Project Type wins, including live formats. Otherwise
for a single named Talent
use the Talent Anchor’s realized credits outside fictional Brand campaigns.
Count a video series and its episodes once as video_series. Group lineup
appearances under their outermost festival or live show, using the latest
credited appearance. Keep each other direct Project separate. For equal
dates choose the credit with the lowest Project id.

Rank formats supported by direct credits first. Lineups can supply a remaining
choice only for a type without direct credits. Never add lineup counts to a
direct count. Within each tier sort by distinct count descending, latest
credited start date descending, then type ascending. Return up to two
different formats with their supporting counts and latest credit. Use the
first for ranking. Without eligible credits default to video_series.
These rules leave the underlying history and experience scoring unchanged.
Run the unmodified Talent Anchor group search with this type. Include
the resolved type on each Opportunity. The Engine never creates a Project.

## Project facts

Use started active and finished Projects. List qualifying credits newest
first, breaking ties by Project id. Periods use the historical overlap rule.
A series roster or compilation cannot establish a shared appearance or
increase an episode count. Show archive evidence separately for an individual.
A pair requires direct credits on the same Project. Show shared lineups
separately. For a relationship without direct credits, use the Engine's
two-step path and cite the Project on each side. Missing credits establish
only the limits of the catalogue. Never award points or generate a Pitch.

For film appearances, count each realized film once. A cast-only list
requires a lead, featured or guest Role for every requested Talent.
A general list of film work also includes other credited Roles.

A recording lookup addresses one realized song or music video directly.
List the lead and featured performers even when a named writer has no
performance credit. Read music, lyrics and unspecified authorship separately
from reviewed statements in the current Project description backed by the
reviewed source. Omit unsupported writing credits if the evidence changes.
These annotations never add a participation, collaboration or ranking signal.
Skills and production roles cannot establish writing. Missing evidence is
an unknown, including for a named Talent.

For songs, require lead or featured credits on a song or music video for
each named Talent. Count a recording once when linked by a song parent
or the same YouTube video id. Prefer the song entry. Similar titles alone
do not establish identity.

## Role-specific pair requirements

Apply each requirement before ranking. Compare only direct credits on
realized Projects. A performance requires lead or featured roles for both
Talents on the same song or music video. Production requires a producer
and a performer on the same musical credit. Direction requires a director
and performer on a music video. Treat an episode or series as a podcast
or interview when it or an ancestor has the podcast/interview Genre.
Entertainment covers series, episodes, films and direct live shows.
Lineups, compilation credits and series guest records cannot establish
direct work. A pair without a comparison target cannot pass a requirement.

Filter the shared Project by the rule's period before choosing the newest
credit. Use the same interval overlap as individual history, capped at today.
With `only`, require a credit inside the period and reject the entire group
if any compared pair has work of this kind extending outside it. With an
exclusion, reject only shared credits overlapping its own period. Keep
connection points and other scoring components independent of these dates.

Show the newest qualifying credit with both Roles per positive requirement
and participating pair. For exclusions report only absence in the catalogue.

Group enumeration may prune candidates who cannot fill any of a fully
specified set of positions. A forbidden pair eliminates every group
containing it. A required shared credit can come from any pair in a trio.
Keep the same exact ordering, tie-breaks, assignments and explanations.
