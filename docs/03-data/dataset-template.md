# Dataset template

The Dataset is prepared before the event and is written: `data/seed/`
(December 2026, 118 Talents). The tables below say what it contains. Talents and Projects are real
and come only from public information (allowed in writing by the organiser
on 8 December 2026). There are no Brands, campaigns, Fees, Budgets,
unavailability or Exclusivities: these fields stay empty until the group
gives real values, for example through Edit. It is described in the project description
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
for every record. No invented records.
Set `updatedAt` to the last update, in ISO 8601 UTC.

## Sizes

| Table | Count | Notes |
|-------|-------|-------|
| divisions | 3 | Global Records and Global Talent United, the units that publicly have Talents; plus `div_externi` ("Colaboratori externi"), the Division of every External Talent |
| talents | 118 | Real Talents in the catalog: 30 in Global Talent United, 25 in Global Records, 63 External |
| genres | 12 | Real genre words are fine (pop, trap, folk, comedy...) |
| audienceSegments | 12 | E.g. "Gen Z, urban": age band 18_24, geography urban, interest "music and gaming" |
| skills | 39 | E.g. interviewing, improvisation, singing live, dancing, acting, editing, hosting, challenges, comedy writing |
| brandCategories | 0 | Empty with the Brands (Graph rule 1) |
| brands | 0 | None until real ones are approved |
| projects | 354 | Real-project catalog entries |
| restrictions | 0 | None: an invented Restriction between real people suggests a real conflict between them |
| unavailability | 0 | Not public |
| exclusivities | 0 | Not public |

## Project mix

| What | Count | Notes |
|------|-------|-------|
| video_series | 27 | 9 active, 18 finished. Testul Poligraf, BigBro Podcast and A fost o Glumă have Open Roles, needed Skills and Audience Segments. Their Open Role counts are the team's estimate of the show's format, labelled so on screen. |
| episode | 97 | 96 individual episodes and one annotated Testul Poligraf Best Of compilation. Record each episode’s actual host for hosted series. One BT Talks episode is held for host verification. |
| festival and live_show | 84 | NIBIRU and 79 programs, Beach, Please! and its two editions, and the 2024 Bucharest Gaming Week broadcast. |
| song, music_video, film | 146 | Includes 34 songs, 93 music videos and 19 films. |
| Total | 354 | 874 Project–Talent credits. |

The L6 API control that includes the Testul Poligraf compilation in the
guest list now needs a history filter without `types: ["episode"]` to
reproduce the full archive. The episode-only filter keeps the same 35
guests and omits the montage from the supporting credits.

The episode rule changes the L6 diagnostic for Alex Velea’s previous
collaborators (case 6). BRomania, previously fourth at 68, shared only
the series roster. Ursaru enters tenth at 56 with the recording
`prj_alex_velea_ursaru_mala`. Keep the held-out controls unchanged.

For the next Testul Poligraf casting, Returning Guests is off. Exclude
each Talent already credited on an episode from both single and group
results, even with a new partner. Keep the historical credits intact.
This is a casting preference for the demo. A fost o Glumă continues to
allow Returning Guests.

xSlayder and iRaffael share five public credits. They appear together in
one episode of Theo Zeciu's haunted locations series, a Bucharest Gaming
Week livestream and three videos on iRaffael's channel. Those three videos
are grouped as a series for the catalog. Only the host is on the series,
with both Talents credited on each episode. Each appearance has its own
source and publication date.

### NIBIRU

`prj_nibiru` represents the continuing live program at Costinești as an
active `live_show`. Its start date is the public launch on 29 July 2025.
Selly, co-founder and CEO, has the producer Role on the parent. The
[organiser’s season report](https://nibiru.net/article/nibiru-incheie-primul-sezon-2026)
covers 16 July through 6 September 2026. Its figures describe the entire
season. The Dataset covers a documented subset of the program.

Two preview broadcasts, four festivals and 73 other shows have their own
Project records. Keep each festival together and split recurring shows by
stage and program date, including sets after midnight. Credit only Talents
named for that program. A published lineup establishes shared billing.
It does not establish personal familiarity or confirm every appearance.
Each Project cites the organiser, ticketing page, broadcaster or dated
listings used. Announced 2027 dates carry no Talent credits.

### Adrian Elicopter

Adrian Dumitru also publishes as Adrian Elicopter de Luptă. His credits
include the existing Testul Poligraf episode with Petre Ștefan and the
first Buzz House film. The three Minte-mă frumos editions and two sets
of culinary vlogs are catalog groupings by channel. Only the host is on
each parent. The nine episodes link to the original videos.

The Audience Segment reflects the content and reported young audience.
It is an editorial classification. Reach and Trend use the same
[YouTube channel](https://www.youtube.com/@adrianelicopterdelupta/).
[vidIQ](https://vidiq.com/youtube-stats/channel/@adrianelicopterdelupta/)
reports 55,500 subscribers at the end of December 2025 and 80,000 on
12 December 2026, above the 5% threshold for rising. Fee and Persona
remain empty. The portrait and its agency source are in
`public/assets/talents/`.

### Iorga

[Elite Media United](https://www.elitemediaunited.com/influenceri/iorga/)
lists Ana Maria Iorga as Iorga. She is an External Talent, distinct from
Paul Iorga. Her credits include both films listed by
[CineMagia](https://www.cinemagia.ro/actori/ana-maria-iorga-2314863/),
season 3 of Fugiți de acasă and a Minte-mă frumos episode. Her
[Testul Poligraf appearance with Adrian Elicopter](https://www.youtube.com/watch?v=cM5_IaD4xcs)
on 25 February 2024 counts for the Returning Guests rule.

The Audience Segment is an editorial classification based on her fashion
and lifestyle content. Reach and Trend remain empty because no subscriber
count could be verified for a YouTube channel of her own. The portrait
comes from her agency.

### Global Records artists

The label lists [Zodier](https://globalrecords.com/our-artists/zodier/),
[Adi Istrate](https://globalrecords.com/our-artists/adi/),
[NOUA UNSPE](https://globalrecords.com/our-artists/noua-unspe/) and
[Bastien](https://globalrecords.com/our-artists/bastien/). Use one Talent
for NOUA UNSPE and his production alias 911. On “Luna și stelele”,
the label credits Bastien as featured and 911 as producer. Bastien's
writing credit on “Unde ești acum” stays in the description because the
Role list has no songwriter entry.

Audience Segments are editorial classifications based on repertoire and
programming. Reach uses each official YouTube channel. Trend compares the
December 2025 vidIQ monthly figure with the December 2026 channel count.
All four increases exceed 5%. The Talent sources include channel IDs and
observations. The portraits come from the label's artist pages.

### Manele and hip-hop collaborations

Costel Biju, Florin Salam, Tzancă Uraganu, Jador, Denis Râmniceanu,
Nicolae Guță, Ursaru and Madatorricelli are External Talents. Audience
Segments describe editorial fit. Each Talent cites a YouTube channel
and its December 2025 and December 2026 subscriber counts. The portraits
come from those channels, including the [Ți-am furat femeia video](https://www.youtube.com/watch?v=UZl-wS9hHCc)
for Madatorricelli.

Six Testul Poligraf episodes document seven of these Talents as guests.
Ursaru appeared with [Petre Ștefan](https://www.youtube.com/watch?v=uqLEEGh1VnY)
and [Madatorricelli](https://www.youtube.com/watch?v=uHfjTXXh2BY).
Keep each episode separate. Credit individual tracks on
[HOT BOYZ SUMMER](https://www.youtube.com/watch?v=KkBBaCb8MMI) so that
different duets on the same release do not imply a shared performance.

## Per Talent

Attach Genres, Skills, Roles, Platforms and Audience Segments for
which there is evidence. Use the producer's brief for the intended
audience, Skills and Open Roles of a Project. A historical credit
belongs in `projectTalents`.

All 118 Talents have Audience Segments. None has a Fee.
Reach is the rounded public subscriber count of the Talent's own
YouTube channel. It is populated for 106 Talents. Trend is populated for
100 Talents with comparable observations of the same channel.

The producer defines `calm`, `playful`, `intense` and `warm` consistently
and fills the three Persona fields from representative samples. 77 of 118
Talents currently have Persona populated (43 new Talents proposed for review).

## Rules

1. Talents, Divisions and Projects are real. Every Talent, Project and
   link between them (who was on which Project, in which Role) must be
   checkable in public information. Never invent a public fact or a Brand.
   No images, voices or music in seed data. The team confirmed
   permission for public Talent portraits on the Globe for this demo.
   Keep the assets and their source references separate from Active Data.
2. Ids are lower case, prefix + short slug: `tal_george_tanase`.
3. The Dataset must answer the four scenarios of the January demo
   (`00-product/demo-script.md`, first note).
4. The Dataset must satisfy "Graph rules" in `01-architecture/data-model.md`:
   no orphans, one whole.
5. Choose Talents so the group's real structure shows: producers shared
   across artists, creators who host video series, artists appearing at a
   festival, a few cross-Division Projects (the product finds the gaps).
6. Links are stored only when true. Do not give a Talent a Genre, Skill or
   Platform to make a result look better.
7. The music producer checks every public fact against its source before
   the event.
8. No Demonstration Values. A field that is not public stays empty.

## Done means

1. The checked Dataset loads into an empty Store with db:seed or a populated Neon Store with the approved cumulative import.
2. Every rule of `data-model.md` holds: unique names, existing ids, every
   `brand_campaign` has a Brand, every `episode` has a Parent Project, the
   Graph rules.
3. "Demonstration value" appears nowhere in `data/seed/`, and no Talent is
   credited on an invented campaign.
4. The four scenarios of the January demo give the expected answers.

The cumulative export contains 855 Project credits, 476 Project–Platform links and 492 Talent–Skill links. The reviewed seed has 874 Project credits and 525 Talent–Skill links. It includes adventure reality experience for Adrian Elicopter on Fugiți de acasă (season 3), 19 additional credits and 32 further Skill links. Skills are curated labels. Recheck their evidence when credits change. Use the full 23 JSON files once. Never apply the separate delta on top.

For reviewed film additions, use lead for documented principals and featured for other verified cast. Keep one Role per Project and Talent. Prefer cast to producer when adding a new link. Preserve existing credits.

On a valid cumulative preview, `db:import` reports advisory `consistency` findings separately from reconciliation `review`. Check realized credits against episode guest and host, featured musical performance, film cast and production, music video direction and reviewed adventure reality Skills. Compilations are excluded. Review unlinked full names in guest and director descriptions against the original source. A mention alone cannot establish a credit. Check historical Roles missing from casting profiles separately. Check Reach against dated channel snapshots, shared channels and incomplete channel links. These flags never grant eligibility, infer a Skill or rewrite Reach.

Talent gender is optional. Record only documented or confirmed values
(female, male, non_binary). An unclassified Talent stays eligible for
searches without this criterion.

For an existing Neon Store, preview with `npm run db:gender`. Only the
migration operator needs `DATABASE_OWNER_URL` for `npm run db:gender -- --apply`.
It must point to the same endpoint and database as `DATABASE_URL`. This
transaction adds the column, fills missing reviewed values and advances
Data Version once. Repeat the preview to verify zero changes. Leave the
owner connection unset for development and deployment.
