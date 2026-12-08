# Dataset template

The Dataset is prepared before the event and is listed in the project
description as "fictional dataset, written by the team with AI assistance".

## Files (in `data/seed/`)

One JSON file per table of `data-model.md`, each a list of objects with the
fields in camelCase, including `id`:

`divisions.json`, `genres.json`, `audienceSegments.json`, `skills.json`,
`brandCategories.json`, `talents.json`, `talentGenres.json`,
`talentAudiences.json`, `talentSkills.json`, `talentRoles.json`,
`talentPlatforms.json`, `unavailability.json`, `exclusivities.json`,
`restrictions.json`, `brands.json`, `brandAudiences.json`, `projects.json`,
`projectTalents.json`, `projectGenres.json`, `projectAudiences.json`,
`projectPlatforms.json`, `projectSkills.json`, `projectRoles.json`.

For (S) tables set `source` to "Dataset" and `updatedAt` to
"2026-12-01T00:00:00Z".

## Sizes

| Table | Count | Notes |
|-------|-------|-------|
| divisions | 5 | Invented names, e.g. a label, a creator network, a film studio, a festival, a brand studio |
| talents | 40 | About 12 singer, 8 youtuber, 6 tiktoker, 5 producer, 3 actor, 3 director, 3 host; 6 to 10 per Division; 6 of them External |
| genres | 12 | Real genre words are fine (pop, trap, folk, comedy...) |
| audienceSegments | 12 | E.g. "Gen Z, urban": age band 18_24, geography urban, interest "music and gaming" |
| skills | 15 | E.g. interviewing, improvisation, singing live, dancing, acting, editing, hosting, challenges, comedy writing |
| brandCategories | 5 | E.g. soft drinks, telecom, fashion, banking, snacks |
| brands | 10 | Invented names; 2 Brands in each category |
| projects | 60 | See "Project mix" |
| restrictions | 3 | |
| unavailability | 5 | None touching January 2027 for a Talent who can play guest |
| exclusivities | 4 | Each still running on 13 December 2026 |

## Project mix

| What | Count | Notes |
|------|-------|-------|
| video_series | 3 | Each `active`, with a host on the series itself, Open Roles, needed Skills, Genres, Audience Segments, Platforms and a Budget. One of them is SERIES_S of the demo |
| episode | 15 | About 5 per series, `finished`, each with the host and 1 to 3 guests |
| festival | 1 | With 2 `live_show` editions as its children (counted here: 3 Projects) |
| brand_campaign | 10 | One per Brand, with Audience Segments |
| song, music_video, film | 24 | Dates 2023-01 to 2026-11, `finished` |
| Total | 60 | |
| proposed Projects | 5 | Dated 2027, with Open Roles, needed Skills and a Budget; they may have no Talent yet |

## Per Talent

1 to 3 Genres (none for actors and directors is fine), 2 to 4 Audience
Segments, 2 to 5 Skills, 1 to 3 Roles they can play, 1 to 3 Platforms,
Reach between 20,000 and 3,000,000 with a Trend, all three Persona fields,
a Fee between 500 and 30,000.

Leave out on purpose, so Unknowns appear: Audience Segments for 2 Talents,
Fee for 4 Talents, Reach for 4 Talents.

Fill Persona the same way for everyone: before starting, the producer
says in one sentence each what `calm`, `playful`, `intense` and `warm`
mean, and the same person fills the three Persona fields for all 40
Talents.

## Rules

1. Everything is invented. Search every Talent, Brand, Division and Project
   name online; if it matches a real artist, company or work, change it.
   Real festivals, series and brands may be used as a mental model for the
   shape of a record, never as its name.
2. Ids are lower case, prefix + short slug: `tal_mira_voss`.
3. The Dataset must satisfy "What the Dataset must contain" in
   `00-product/demo-script.md`. Write the real cast names into that file.
4. The Dataset must satisfy "Graph rules" in `01-architecture/data-model.md`:
   no orphans, one whole.
5. Make it feel like a real group: producers shared across artists,
   creators who host video series, artists appearing at the festival,
   a few cross-Division Projects but not many (the product finds the gaps).
6. Links are stored only when true. Do not give a Talent a Genre, Skill or
   Platform to make a result look better.
7. The music producer reviews it for realism before the event.

## Done means

1. `npm run db:seed` loads it with no error (checked on the day).
2. Every rule of `data-model.md` holds: unique names, existing ids, every
   `brand_campaign` has a Brand, every `episode` has a Parent Project, the
   Graph rules.
3. The demo cast table in `demo-script.md` has real names.
4. Before the event, the team has checked the demo by hand on paper, using
   `engine.md`: for the step 1 Query, B scores higher than C, and C higher
   than every other Talent who can play guest.
