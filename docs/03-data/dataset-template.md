# Dataset template

The Dataset is prepared before the event and is written: `data/seed/`
(December 2026, V7.2 — 103 Talents). The tables below say what it contains. Talents and Projects are real
and come only from public information (allowed in writing by the organiser
on 8 December 2026). Brands are fictional. Fields that are not public are
empty or Demonstration Values. It is described in the project description
as `05-ops/submission.md` says.

## Files (in `data/seed/`)

One JSON file per table of `data-model.md`, each a list of objects with the
fields in camelCase. Link tables use their documented composite keys:

`divisions.json`, `genres.json`, `audienceSegments.json`, `skills.json`,
`brandCategories.json`, `talents.json`, `talentGenres.json`,
`talentAudiences.json`, `talentSkills.json`, `talentRoles.json`,
`talentPlatforms.json`, `unavailability.json`, `exclusivities.json`,
`restrictions.json`, `brands.json`, `brandAudiences.json`, `projects.json`,
`projectTalents.json`, `projectGenres.json`, `projectAudiences.json`,
`projectPlatforms.json`, `projectSkills.json`, `projectRoles.json`.

For (S) tables set `source` to the public source (site name or address)
for real records, and to "Demonstration value" for invented records.
Set `updatedAt` to the last update, in ISO 8601 UTC. Demo fees and budgets carry a field-level marker in `source`.

## Sizes

| Table | Count | Notes |
|-------|-------|-------|
| divisions | 3 | Global Records and Global Talent United, the units that publicly have Talents; plus `div_externi` ("Colaboratori externi"), the Division of every External Talent |
| talents | 103 | Real Talents in the catalog: 30 in Global Talent United, 21 in Global Records, 52 External |
| genres | 12 | Real genre words are fine (pop, trap, folk, comedy...) |
| audienceSegments | 12 | E.g. "Gen Z, urban": age band 18_24, geography urban, interest "music and gaming" |
| skills | 15 | E.g. interviewing, improvisation, singing live, dancing, acting, editing, hosting, challenges, comedy writing |
| brandCategories | 5 | E.g. soft drinks, telecom, fashion, banking, snacks |
| brands | 10 | Fictional names (rule 1); 2 Brands in each category |
| projects | 163 | 148 real-project catalog entries, 10 fictional Brand Campaigns, 5 demonstration proposals |
| restrictions | 0 | None: an invented Restriction between real people suggests a real conflict between them |
| unavailability | 5 | Demonstration Values. None touching January 2027 for a Talent who can play guest |
| exclusivities | 4 | Demonstration Values, held by fictional Brands. Each still running on 13 December 2026 |

## Project mix

| What | Count | Notes |
|------|-------|-------|
| video_series | 20 | 8 active, 12 finished. Testul Poligraf, BigBro Podcast and A fost o Glumă have Open Roles, needed Skills, Audience Segments and a demo Budget. A fost o Glumă is S of the demo. |
| episode | 53 | Finished; each links to its parent and includes every Talent credited as a host on that parent. One BT Talks episode is held for host verification. |
| festival and live_show | 3 | Beach, Please! and its two editions. |
| brand_campaign | 10 | One per fictional Brand. Each has one Talent and Demonstration Values. |
| song, music_video, film | 72 | Finished: 11 songs, 43 music videos and 18 films. |
| proposed Projects | 5 | Dated 2027, with Open Roles, required Skills and a Budget. Demonstration Values. |
| Total | 163 | 446 Project–Talent credits. |

## Per Talent

Attach Genres, Skills, Roles, Platforms and Audience Segments for
which there is evidence. Use the producer's brief for the intended
audience, Skills and Open Roles of a Project. A historical credit
belongs in `projectTalents`.

All 103 Talents have Audience Segments; 67 are without a Fee (36 hold demo Fees).
Reach is the rounded public subscriber count of the Talent's own
YouTube channel. It is populated for 92 Talents. Trend needs comparable
observations of the same channel and is currently empty for all Talents.

The producer defines `calm`, `playful`, `intense` and `warm` consistently
and fills the three Persona fields from representative samples. 77 of 103
Talents currently have Persona populated (43 new Talents proposed for review).

## Rules

1. Talents, Divisions and Projects are real. Every Talent, Project and
   link between them (who was on which Project, in which Role) must be
   checkable in public information. Never invent a public fact. Brands are
   fictional: search every Brand name online; if it matches a real company,
   change it. No images, voices or music in seed data. The team confirmed
   permission for public Talent portraits on the Globe for this demo.
   Keep the assets and their source references separate from Active Data.
2. Ids are lower case, prefix + short slug: `tal_george_tanase`.
3. The Dataset must satisfy "What the Dataset must contain" in
   `00-product/demo-script.md`. Write the real cast names into that file.
4. The Dataset must satisfy "Graph rules" in `01-architecture/data-model.md`:
   no orphans, one whole.
5. Choose Talents so the group's real structure shows: producers shared
   across artists, creators who host video series, artists appearing at a
   festival, a few cross-Division Projects (the product finds the gaps).
6. Links are stored only when true. Do not give a Talent a Genre, Skill or
   Platform to make a result look better.
7. The music producer checks every public fact against its source before
   the event.
8. Demonstration Values are allowed only for fields that are not public:
   Fee, Budget, unavailability, Exclusivity, Restriction, proposed Projects,
   and Brands with their campaigns. Which ones are used is an open item in
   `PROJECT-BRIEF.md` section 7. The presentation says which values are
   Demonstration Values.

## Done means

1. `npm run db:seed` loads it with no error (checked on the day).
2. Every rule of `data-model.md` holds: unique names, existing ids, every
   `brand_campaign` has a Brand, every `episode` has a Parent Project, the
   Graph rules.
3. The demo cast table in `demo-script.md` has real names.
4. The Engine returns B, E, C in that order for the step 1 Query, and B,
   C with External Talents switched off. Every item in "What the Dataset
   must contain" in the demo script holds.
