# Data model

Source of truth for tables, fields and allowed values.

There are three main kinds of record: Talents (people), Projects and
Brands. Sub-categories are a `type` value, never a separate table.

## Conventions

- Every table has a text primary key `id` with the prefix shown below.
- Dates are `YYYY-MM-DD`. Timestamps are ISO 8601 in UTC.
- Tables marked (S) also have `source` (text, required) and `updated_at`
  (timestamp, required).
- Column names in the database are snake_case; in JSON and code, camelCase.
- Money (`fee`, `budget`) is a whole number in one currency, euro.

## Allowed values

| Name               | Values |
|--------------------|--------|
| TalentType         | `singer`, `youtuber`, `tiktoker`, `producer`, `actor`, `director`, `host` |
| ProjectType        | `song`, `music_video`, `video_series`, `episode`, `festival`, `live_show`, `film`, `brand_campaign` |
| ProjectStatus      | `proposed`, `active`, `finished` |
| Role               | `lead`, `featured`, `host`, `co_host`, `guest`, `comedian`, `mentor`, `challenge_maker`, `producer`, `director` |
| Platform           | `youtube`, `tiktok`, `instagram`, `tv`, `live` |
| EnergyLevel        | `low`, `medium`, `high` |
| EnergyType         | `calm`, `playful`, `intense`, `warm` |
| CommunicationStyle | `serious`, `comic`, `mixed` |
| Trend              | `rising`, `stable`, `falling` |
| AgeBand            | `under_18`, `18_24`, `25_34`, `35_44`, `45_plus` |
| Geography          | `urban`, `rural`, `national`, `diaspora`, `international` |
| ProposalAction     | `add`, `edit`, `remove` |
| ProposalEntity     | `unavailability`, `talent`, `project`, `restriction` |
| ProposalStatus     | `pending`, `approved`, `rejected` |
| ProposalOrigin     | `ai`, `form` |

Labels for these values come from the translation files (`enum.*`).

## Shared lists

**divisions** (prefix `div_`): `name` required, unique.

**genres** (prefix `gen_`): `name_ro`, `name_en`, both required.

**audience_segments** (prefix `seg_`)

| Field     | Type      | Rule |
|-----------|-----------|------|
| name_ro   | text      | required |
| name_en   | text      | required |
| age_band  | AgeBand   | required |
| geography | Geography | required |
| interest_ro, interest_en | text | required |

Segments are compared as whole items. The three attributes are shown, not
scored.

**skills** (prefix `skl_`): `name_ro`, `name_en`, both required.

**brand_categories** (prefix `cat_`): `name_ro`, `name_en`, both required.

## Talents

**talents** (prefix `tal_`) (S)

| Field               | Type               | Rule |
|---------------------|--------------------|------|
| name                | text               | required, unique |
| type                | TalentType         | required |
| division_id         | divisions          | required |
| is_external         | boolean            | required, default false |
| reach               | integer            | optional, 0 or more; empty means not known |
| reach_trend         | Trend              | optional |
| bio                 | text               | optional, at most 300 characters |
| energy_level        | EnergyLevel        | optional |
| energy_type         | EnergyType         | optional |
| communication_style | CommunicationStyle | optional |
| fee                 | integer            | optional, 0 or more; empty means not known |

Link tables, each pair unique:

| Table            | Fields |
|------------------|--------|
| talent_genres    | `talent_id`, `genre_id` |
| talent_audiences | `talent_id`, `segment_id` |
| talent_skills    | `talent_id`, `skill_id` |
| talent_roles     | `talent_id`, `role` (Role): a Role the Talent can play |
| talent_platforms | `talent_id`, `platform` (Platform) |

**unavailability** (prefix `una_`) (S): `talent_id`, `start_date`,
`end_date` (not before start), `reason` (text, optional).

**exclusivities** (prefix `exc_`) (S): `talent_id`, `brand_id` (the Brand
that holds the Exclusivity), `start_date`, `end_date` (not before start).
It blocks Brands of the same Brand Category other than `brand_id`.

**restrictions** (prefix `res_`) (S): `talent_a_id`, `talent_b_id`
(different, stored with the smaller id first), `reason` (text, required).

## Projects

**projects** (prefix `prj_`) (S)

| Field       | Type          | Rule |
|-------------|---------------|------|
| title       | text          | required |
| type        | ProjectType   | required |
| parent_id   | projects      | optional; the Parent Project. Parent chains must be acyclic and may have multiple levels. Required when type is `episode`. |
| description | text          | optional, at most 400 characters |
| status      | ProjectStatus | required |
| start_date  | date          | required |
| end_date    | date          | optional, not before start |
| brand_id    | brands        | optional; required when type is `brand_campaign` |
| budget      | integer       | optional, 0 or more; empty means not known |
| returning_guests | boolean  | required, default false; Returning Guests. Used only when type is `video_series` |

Wherever these docs say "the date of a Project", it is `start_date`.

Link tables, each pair unique:

| Table             | Fields |
|-------------------|--------|
| project_talents   | `project_id`, `talent_id`, `role` (Role): what the Talent did |
| project_genres    | `project_id`, `genre_id` |
| project_audiences | `project_id`, `segment_id`: the audience the Project aims at |
| project_platforms | `project_id`, `platform`: where it is published |
| project_skills    | `project_id`, `skill_id`: a Skill the Project needs |
| project_roles     | `project_id`, `role`, `count` (integer, 1 or more): an Open Role |

In the Dataset, a Project that is not `proposed` has at least one Talent.
A series lists its permanent team. A series-level guest credit records a
past appearance, even when the episode is unknown. A hosted series requires
a credited host on each episode, including through intermediate seasons.
Credit the actual host, who may be a substitute. If an episode lists only
regular hosts, keep the full host list check. Never infer attendance
from the series roster.

The V1 Dataset stores compilations under episode. Record the reviewed video
Sources in `src/shared/compilations.json` alongside catalogue changes. A
compilation preserves the credited appearances for history and casting.
Its publication date and cast establish no particular recording together.
Never infer the contents of a montage from titles or dates.

## Brands

**brands** (prefix `brd_`) (S): `name` required, unique; `category_id`
(brand_categories) required.

**brand_audiences**: `brand_id`, `segment_id`. Pair is unique.

A Brand's campaigns are the Projects whose `brand_id` points to it.

**meta**: one row, `data_version` (integer, starts at 1).

## Graph rules

The data is one graph. Every record is linked to something, and a search
may start from any Talent, Project, Brand, Genre or Audience Segment.

1. No orphans. Every Talent has a Division and at least one Genre, Audience
   Segment or Project. Every Brand has at least one Project. Every Genre,
   Audience Segment, Skill, Brand Category and Division is used at least
   once.
2. One whole. Following any link in either direction, every record can be
   reached from every other record.
3. Links are stored only when true. A missing link is information: a Talent
   with no link to a Genre is not of that Genre.
4. Strong and weak links. A shared credit on a finished or active Project started by today gives a strong
   link except festival lineups and live shows in a festival or live-show programme
   tree (including NIBIRU). Those give co-participation only. Compilations
   and guest credits on a video series give no strong link. For co-appearance
   require both Talents on the same individual episode. Regular members of
   a series team can still share direct work on the series. A separate direct
   credit still counts. Structural graph connectivity uses all links. Only a strong
   link gives a direct Connection and this is the only link the Connection Path and the `connection`
   score use. Sharing a Genre, Audience Segment, Skill, Platform, Division
   or Brand is a weak link, used for filtering, scoring by overlap and
   moving between pages. Weak links never count as steps of a Connection
   Path.

## Deleting

Deleting a Talent also deletes its rows in every talent link table,
project_talents, restrictions, unavailability and exclusivities. Deleting a
Project also deletes its rows in every project link table; Projects that
had it as Parent Project lose their `parent_id` unless they are `episode`,
in which case they are deleted too. Repeat for each deleted episode. Refuse a removal if detaching a surviving Project would turn a lineup into a direct credit. Remove the dependent programmes first if their credits should also be deleted.

## Derived, never stored

- Connection: two Talents have a Connection when they share a direct credit under rule 4.
- Collaborated with, shares audience with, shares Skills with, Brands
  worked with, Brand Categories worked in, a Talent's Project history: all
  calculated when a page is opened.
- Target, Opportunity, Opportunity Score, Reason, Risk, Unknown: see
  `engine.md`.

## Proposals (not Active Data)

**proposals** (prefix `prp_`)

| Field       | Type           | Rule |
|-------------|----------------|------|
| action      | ProposalAction | required |
| entity      | ProposalEntity | required |
| record_id   | text           | required for `edit` and `remove`, empty for `add` |
| before      | JSON           | empty for `add`; the current values otherwise |
| after       | JSON           | empty for `remove`; the new values otherwise |
| summary     | text           | required; one sentence a person can read |
| source      | text           | required |
| reason      | text           | required |
| origin      | ProposalOrigin | required |
| status      | ProposalStatus | starts `pending` |
| created_at  | timestamp      | required |
| decided_by  | text           | set on decision; the fixed text `Marketing team` |
| decided_at  | timestamp      | set on decision |

Allowed combinations and the shape of `after`:

| Entity         | Actions            | Fields in `after` |
|----------------|--------------------|-------------------|
| unavailability | add, edit, remove | add has talentId, startDate, endDate, reason. Edit has availableFrom, availableTo |
| talent         | add, edit, remove  | name, type, divisionId, isExternal, reach, reachTrend, bio, energyLevel, energyType, communicationStyle, fee |
| project        | add, remove        | title, type, parentId, description, status, startDate, endDate, brandId, budget, returningGuests, talents: list of {talentId, role} |
| restriction    | add, remove        | talentAId, talentBId, reason |

For a calendar edit, keep the full original record values in `before`.
The inclusive release must be inside the original interval. On approval
reject a changed original interval. Retain the unchanged days on either
side together in the transaction, preserving the original reason. A full
release uses remove. Each affected record gets its own Proposal.

For a Talent `edit`, `before` and `after` contain only the fields that change. All
other records (Exclusivity, link tables, Brands, shared lists) change only
through the Dataset.

A Proposal is accepted, and later applied, only when Active Data after it
still keeps the rules of this file: the rules of each record, the rules of
"Projects" for a Project that is not `proposed` and for the host of an
episode, the Division of an External Talent, and Graph rules 1 and 2. One
exception: a Talent added by a Proposal may have no Genre, Audience Segment
or Project yet, because a Proposal cannot give it one; its Division links
it to the rest.

## Applying an approved Proposal

In one transaction:
1. For `edit` and `remove`, check the record still exists. If not, stop
   with error `proposal_stale`; the Proposal stays pending. The same
   holds for a Proposal that Active Data no longer allows for another
   reason: an `add` whose Talent, Parent Project or Brand is gone, or a
   Talent name that another Talent took meanwhile.
2. Apply the change. New records get a new id.
3. On the added or edited record set `source` to the Proposal's `source`
   and `updated_at` to now.
4. Set the Proposal to `approved` with `decided_by` and `decided_at`.
5. Add 1 to `data_version`.

Rejecting sets `rejected`, `decided_by`, `decided_at` and changes nothing
else.

## Done means

- `npm run db:seed` refuses, with a message naming the file and field, any
  seed file that breaks a rule above, including Graph rules 1 and 2.
- No code path writes to an Active Data table except seed, reset and
  "Applying an approved Proposal".

### Talent gender

The nullable casting field `gender` uses female, male or non_binary. Use
explicit public biography descriptions or confirmed catalogue entries.
Leave unverified entries empty. Do not assign a value from a name, image,
voice or inferred interests. New Talents start without a value.
For The Motans and Carla's Dreams the casting value refers to the lead
performer, as confirmed by the team. The same review confirmed Zbir,
Cătălin Măruță, Costel Biju, Ursaru and Madatorricelli.
