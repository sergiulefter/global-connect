# AI

Three jobs, one model client, two providers. The model receives lists in
the prompt and returns JSON. It is not given tools to call.

## Settings (`.env.local`)

| Variable          | Meaning |
|-------------------|---------|
| `MODEL_PROVIDER`  | `local` or `hosted` for direct command-line model runs |
| `LOCAL_BASE_URL`  | Base URL of the local server for Interpret, ending in `/v1` |
| `LOCAL_MODEL`     | Model for Interpret, as the local server knows it |
| `LOCAL_FAST_BASE_URL` | Base URL of the local server for Pitch and Extract; empty means `LOCAL_BASE_URL` |
| `LOCAL_FAST_MODEL` | Model for Pitch and Extract; empty means `LOCAL_MODEL` |
| `LOCAL_API_KEY`   | Optional |
| `LOCAL_MODEL_MANAGER` | Set to `true` for the Mac's on-demand workers. Off by default for other OpenAI-compatible servers. |
| `HOSTED_BASE_URL` | Base URL of the hosted provider's OpenAI-compatible API |
| `HOSTED_MODEL`    | Model name |
| `HOSTED_API_KEY`  | Required when provider is `hosted` |
| `HOSTED_ACCESS_PASSWORD` | Strong, unique shared password for hosted web access. Configure on the server only, separately from the API key. Missing or blank keeps hosted access locked. |
| `AI_TIMEOUT_MS`   | Default 20000 |
| `INTERPRET_RESPONSE_CACHE` | Set to `true` to reuse completed Interpret answers. Defaults to `false`. Restart the app after changing it. |

Web requests default to Local regardless of `MODEL_PROVIDER`. The Header
can unlock the hosted Model Provider for this browser with a password.
Verify the signed session cookie on every Interpret, Extract, Pitch and
status request before selecting a model or reading its cache. Ignore
unsigned, invalid or expired cookies. Switching to Local deletes the cookie.
The session lasts at most eight hours. Changing the password invalidates
existing signatures. Never log the password or store it in browser storage,
the cookie or Neon. No account or database session is created.

With the local provider, Interpret uses the more accurate model, because a
question read wrong gives wrong cards; Pitch and Extract use the faster
one, because their answers are long (`05-ops/models.md`). The hosted
provider uses one model for all three jobs.

## The model client

One module, one function. It:
1. sends `POST {baseUrl}/chat/completions` with `model`, `messages` (one
   system, one user), `temperature`, and the bearer key if set; `baseUrl`
   and `model` are those of the job (Settings);
2. aborts after `AI_TIMEOUT_MS` (error `ai_timeout`); a connection failure
   or a non-2xx status is `ai_unreachable`, and so are settings that cannot
   be used: an unknown `MODEL_PROVIDER`, no base URL, no model, no key for
   the hosted provider, or an `AI_TIMEOUT_MS` that is not a positive whole
   number;
3. takes the text of the first choice, removes any `<think>...</think>`
   block and any code fence, and keeps the text from the first `{` to the
   last `}`;
4. parses it as JSON and validates it with the Zod schema given by the job;
5. on failure, calls once more, adding the validation errors to the user
   message; a second failure is `ai_invalid_output`. For Interpret the
   second answer must keep every Talent and Project named in the question
   that the first one had, and its `mode` unless `mode` was the error. If
   it does not, or if it fails too, the answer is `out_of_scope` with the
   reason `clarify`, never `ai_invalid_output` and never a different search;
6. logs provider, model, job name, duration and outcome. For Pitch, log
   the validation rules that failed on each rejected attempt, even if the
   retry succeeds. Use fixed labels only. Never log keys, request text,
   model answers or validation messages.

Temperature: 0 for Interpret and Extract, 0.7 for Pitch.

## Local model preparation

The model client sends only the configured model and the exact system
messages required by the current page to `POST {baseUrl}/gc/prepare`.
The Mac coalesces identical work, starts missing workers and prepares
missing prefixes with a one-token completion. An active page renews the
idle timer even when its prompts are already cached. Closing one tab cannot
release a model another tab uses. A suspended browser resumes on return.

The managed Mac can restore the unchanged part of Interpret and Extract
up to the date value from SSD. It processes the current date and periods
before publishing the exact full system message in memory. Keep the
prompt order and the full answer cache key intact. See
[Mac operations](../05-ops/models.md#managed-mac).

For managed Local calls an explicit HTTP 202 preparation response means
generation has not started. Allow up to four minutes for preparation,
then apply the normal response timeout. Never replay a submitted generation
on a network error. Hosted calls and unmanaged settings are unchanged.

## What every prompt must contain

Prompts are written during the event. Each one must contain:
1. the job in one sentence and "answer with one JSON object only";
2. the exact output fields and allowed values;
3. the instruction to use only ids from the lists provided;
4. today's date in `Europe/Bucharest`, and for Interpret and Extract a ready-made table of
   periods so the model copies dates instead of calculating them: this
   month, next month, next 2 months, next 3 months, this year, next year
   (each with start and end date). Interpret also gets, for each calendar
   month, its next and its most recent occurrence;
5. two solved examples, one Romanian and one English.

On the Mac, only one request at a time warms a given cold system message
for a model. Other requests for that exact message can proceed as soon as
the worker caches its system tokens. Each keeps its own input and generates
its own answer. A failed warm-up lets another request try. Different system
messages and already warm prompts do not wait for that warm-up. This is
independent of Interpret answer reuse and the app's sharing of identical
requests.

The period table: "this month", "next month", "this year" and "next year"
are whole calendar months and years; "next 2 months" and "next 3 months"
run from today to the same day of the month 2 or 3 months later, or to the
last day of that month when it has no such day. For a calendar month, the
next occurrence is the first one that has not ended, and the most recent
one is the last that has started. For the current month both are this month.

## Job 1: Interpret

Input to the model: the question; lists of Talents (id, name), Projects
(id, title, type), Brands (id, name), Divisions, Genres, Audience Segments
and Skills (id, both names); the allowed values of TalentType, ProjectType,
Role, Platform, EnergyLevel and CommunicationStyle; the period table; and,
when the question follows an answer on screen, the current search: the
fields of the Query on screen that differ from their defaults.
For ranked pair filters, the server keeps the rules and dates. Include
the current intent, result type and group size even when they are defaults
so that a filter-only follow-up still has a visible search to refine.

Output from the model: any subset of the Query fields, plus `unknownNames`
(names in the question that match no Talent, Project or Brand), plus
`unknownStart` (the name of `unknownNames` the question starts from, when
it starts from one), plus `mode` (`new` or `refine`) when a current search
was given, plus `notApplied` (below), plus `excludeGenreIds` (Genres the
question rules out; the server turns each into a negated `genreIds`
condition and keeps the conditions already there), plus `genderWord` (the
word of the question that asks for a gender). Inside a history test the
model may write the podcast/interview Genre as `genreIds`; the server turns
it into the podcasts of the catalogue. The model may write
`projectFacts`. It may not write `pairHistory`, `connectionPreference`,
`nonMusic` or `ideaConstraints`: the server sets those.

For ranked results the model chooses the Anchor when one is requested. Facts use profile filters and historical conditions. A
question may start from a Talent, a Project, a Brand, a Genre or an
Audience Segment, or from nothing. The model never chooses or ranks
Talents as an answer; that is the Engine's work.

The model writes a field only when the question asks for it in words, and
leaves every other field to its default. In particular:
- `resultType: groups` only when the question asks for groups (a group, a
  team, a duo, a trio, pairs). With a Talent Anchor, "who should A work
  with" is `people`. With a Project Anchor, `groups` when the question
  asks for several people together for it ("doi invitați", "o pereche de
  invitați", "a duo", "two guests who know each other"), with `groupSize`
  from that number (2 or 3). "Who should be on the next episode" alone
  stays `people`.
- For a new ranked search without an Anchor, Interpret selects `people`
  for individual casting even if the model omits Result Type. A plural
  Talent type alone requests individual options. Preserve group requests,
  group-specific constraints, and the current Result Type on refinements.
  The shared defaults for manual and saved Queries stay unchanged.
- The Anchor is not repeated in a filter: a Genre Anchor is not also in
  `genreIds`, a Segment Anchor is not also in `audienceSegmentIds`.
- A named time ("luna viitoare", "next month") always gives a period. For
  casting, a month without a year is its next occurrence. In a question
  about the past it is the most recent one. Both are copied from the
  period table.
- `notApplied` copies the exact words that no field can express: a theme, a
  season, a tone ("vară"), or the second half of a double request. The
  search runs without them. A requirement about people or their history
  that the data cannot check still goes in `unverified` and pauses it.
- `talentTypes` only when the question names the kind of person. A
  Skill, a Platform, a Role or a Project Type is not a Talent Type: "can
  sing live" is a Skill, "on TikTok" is a Platform, "comedians" is a Role,
  "for a song" is a Project Type.
- In casting for a podcast, an explicit topic that corresponds to a
  catalogue content Skill requires that Skill. For example, “despre mașini”
  and “about cars” use automotive content. The podcast is the planned
  format. Only require podcast experience when requested. An unmapped
  theme still belongs in `notApplied`.
- `limit` only when the question asks for a number of results. "Three
  people who ..." with no Anchor is one group of 3 (`groupSize`), and so
  is a number of people asked for together for a Project Anchor.
- A name in `unknownNames` is never the Anchor.

After validation the server fills defaults, checks the rules of
`query-spec.md`, and returns the Query. With `groups`, a Genre or Audience
Segment Anchor becomes the matching filter and the Anchor is cleared,
without a retry. If the rules fail, that counts as a
validation failure (step 5 of the client).

### A name the data does not have

The model writes a Best Of as its own Project. A shared episode request with
no individual episode credit for the named Talent gives an empty list.
Pitch may use series rosters as background only. Omit guest summaries and
compilations from its selected work and direct evidence. A question about
guests in multiple episodes requires the guest Role on each counted episode.
Omit series that exclude a participant as a returning guest from possible
Pitch destinations. Retry proposals to place them back on that show.

For a question about who directed a video and who produced its song, the
model writes both Roles on the video. After the call, recover those Roles
for an explicit, unambiguous title even if the model returned writing credits
or refused. Audio production alone uses the producer Role. Video production
still has no corresponding Role. The model refuses requests to
replace a selected member, unsupported pair comparisons, catalogue-wide
writing requirements without coverage or commercial confirmation.
For songwriting on one identified song or music video, including a comparison
with singing, request `projectFacts` of kind `recording`. Include the Talent if
named. After interpretation, verify the title and subject against Active Data.
Recover an unambiguous request even if the model refused or only returned
performances. A short follow-up can refer to a single recording on screen.
Never convert an unknown title, additional criteria or a request for multiple
recordings into a partial lookup. A profile Skill remains a separate question.

An explicit same-episode request that exceeds the documented guest openings receives a
capacity warning. Set simultaneous for explicit participation together or
a request for documented openings, including on refinements. Clear it for
separate appearances. A number of individual options gives a people limit.
Leave the opening counts and assignment to the Engine. Skip Pitch for
alternatives that cannot share the listed places or have no compatible Role.

Check explicit Project and Brand names, count operators, year boundaries,
exclusions and contradictory mandatory conditions against the returned Query.
Validate collaborator and Talent filter ids against names in the question or the
current search. The model writes a request about the people on screen
(“Dintre ei”) as a refinement with the whole changed condition. A date narrowing a single collaboration applies to the same credit,
keeping both participants’ roles.

For facts or historical criteria, including requirements on ranked searches, report missing evidence in unverified and pause the search. Keep the other filters when refining. An unknown name cannot silently drop a requirement. Explicit exclusions may remain warnings. Only future casting uses the following stand-in rules.
If the model puts an unknown name from the question in a historical id
field, report it as unverified. Invented ids still fail validation.
Represent an unverifiable historical requirement once. Keep its explanation
in `unverified` and omit the corresponding history test, including under
negation. Retain independent conditions and restore the earlier condition
when an unverifiable refinement would otherwise erase it. Removing the
explanation then resumes the remaining search in one action.

Treat campaign history scoped to NIBIRU separately from an appearance in a NIBIRU programme plus an independent campaign criterion or a planned campaign.

When the question starts from a company, brand, festival or show that is
in no list ("o campanie eMAG"), the model writes that name in
`unknownStart` (it is also in `unknownNames`):
- If the model knows what it is (as anyone knows eMAG or Dacia), it writes as the Anchor the
  Audience Segment of its main public, or the Genre when the name is a
  music event or brand of one style, from its own general knowledge. The
  answer carries the warning `stand_in` with the name; the Interface says
  that the Anchor stands in for the name and was chosen by the AI. The
  Anchor shows as a Filter Chip like any other and can be changed.
- If it has never heard of it, or the name could be several things, it writes
  no Anchor. The answer carries the warning `unknown_start` with the name,
  and the Interface does not run the Query: it says that the name is not
  in the data and asks for the public or the genre instead. It never shows
  results for a search the question did not ask for.

For a budgeted campaign with an unknown Brand and no usable targeting,
ask for an audience or platform before ranking. On a targeting reply,
carry forward the Budget and report the Brand as `unknown_name`. Keep the
missing Fee notice. A Budget cannot verify affordability.

For a targeted budgeted campaign only, if the model gives an empty
`unknownNames` list but copies the unknown Brand in `unknownStart`, restore
the name to the list and apply the usual name and Anchor validation.
Otherwise the server refuses (validation failure) an `unknownStart` that is not in
`unknownNames`, and an `unknownStart` with an Anchor that is not a Segment
or a Genre. Other names of `unknownNames` give `unknown_name` as before.

### Refining the search on screen

The model receives the current search. A reply describing the missing
campaign target completes that one unfinished question. Send the two
parts together without unrelated conversation history. After an answer, the Interface sends
the current Query with the next question. The model writes `mode`:
- `new` when the question names another starting point or asks something
  that does not build on the current search. The fields written are a
  fresh Query, as without a current search.
- `refine` otherwise ("fără externi", "doar pe TikTok", "acum pentru
  martie", "scoate-l pe X"). The fields written are the changes. The
  server starts from the current search and replaces each field the model
  wrote; a list written replaces the whole current list, so the model
  copies the items it keeps. Two follow-ups are neither:
  - It points at a result on screen without naming anyone ("se potrivesc
    împreună?", "schimbă-l pe al doilea", "de ce ăștia?"): the model writes
    the reason `selection`. "Doar oameni care au mai fost invitați la
    podcasturi" and "fără externi" add a filter, so they are `refine`.
  - The current search is `ideas` and only the style changes ("mai
    amuzant", "pe TikTok"): the reason `idea_request`. "Aceeași idee, dar
    cu INNA în loc de Delia" changes the people, so it is `refine`. "O idee
    pentru Delia și The Motans pe TikTok" is `new`.
  When a refine changes the Anchor, `roleSlots` clears and `resultType`
  and `goal` return to their defaults unless the model wrote them
  (`query-spec.md` rule 9). An idea or a placement with another cast keeps
  its `resultType`.

The result is validated like any Query. The Filter Chips show the new
Query; a filter changed by hand is part of the current search of the next
question. Without a current search, `mode` is ignored.

By default, submitting a question again after the previous answer has
finished makes a fresh model call. Only `INTERPRET_RESPONSE_CACHE=true`
enables reuse of completed answers. Each app server process then keeps
up to 200 validated Interpret answers (Query and warnings) in memory,
evicting the least recently used first. This setting leaves the Model
Provider's prompt cache and the Pitch cache unchanged.

With either setting, concurrent requests with the same inputs share one
model call, including any validation retry. Both sharing and reuse require
the same question after trimming, the same current search, today's date, Data Version, exact system
message and Interpret model settings. The system message covers changes
to the lists even if a reset reuses a Data Version. Errors are never cached.
Each request still checks the Store for removed ids before returning, and
the Engine calculates Opportunities from current Active Data every time.

Examples the prompt must handle (asked on 2026-12-13):

| Question | Expected fields |
|----------|-----------------|
| "Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?" | anchor project `prj_a_fost_o_gluma`, people, period 2027-01-01 to 2027-01-31, roles [guest] |
| "Cu cine ar trebui să colaboreze Antonia ca să ajungă la un public nou?" | anchor talent `tal_antonia`, people, goal new_audience |
| "Find three people from different divisions for a video series who have never worked together" | groups, groupSize 3, differentDivisions true, projectType video_series, collaboration never_worked |
| "Ce au făcut împreună Smiley și Alex Velea?" | projectFacts, the two Talents, relationship |
| "Ce piese au Smiley și Connect-R împreună?" | projectFacts, the two Talents, songs |
| "Un featuring pentru MIRA, dar nu trap." | anchor talent `tal_mira`, people, projectType song, excludeGenreIds [gen_trap] |
| "Who reaches the Romanian diaspora and is active on TikTok?" | anchor segment `seg_diaspora_romanian`, people, platforms [tiktok] |
| "Arată-mi producători care au mai lucrat cu TALENT_A" | anchor talent A, people, talentTypes [producer], collaboration worked_before |
| "Cine se potrivește cu TALENT_A pentru un videoclip, dar nu TALENT_D, cu buget 10000?" | anchor talent A, people, projectType music_video, excludeTalentIds [D], budget 10000 |
| "Who should Xyz Unknown work with?" | unknownNames ["Xyz Unknown"], no anchor |
| "Ce pereche de invitați s-ar potrivi la Testul Poligraf?" | anchor project `prj_testul_poligraf`, groups, groupSize 2, roles [guest] |
| "Pe cine îmi recomanzi pentru o campanie eMAG?" | unknownNames ["eMAG"], unknownStart "eMAG", anchor segment of its public (e.g. `seg_mainstream_national_family`), people |
| "Pe cine îmi recomanzi pentru o campanie Zorbix Qwel?" (a name no one knows) | unknownNames and unknownStart "Zorbix Qwel", no anchor |
| "fără externi", current search anchor talent `tal_inna` | mode refine, includeExternal false; the result keeps the Talent Anchor |
| "schimbă-l pe al doilea", current search `groups` | outOfScope `selection` |
| "mai amuzant", current search `ideas` | outOfScope `idea_request` |
| "Cine ar fi potrivit ca invitat la Testul Poligraf?", current search anchor talent `tal_inna` | mode new, anchor project `prj_testul_poligraf`, roles [guest] |

## Job 2: Extract

Input to the model: the text from the Edit Box; the same lists; the period
table.

Output from the model: `changes`, a list (possibly empty) of objects, each
with a `kind`, a `reason` (one sentence quoting or paraphrasing the text)
and the fields of that kind:

| kind | Fields |
|------|--------|
| `add_unavailability`    | talentId, startDate, endDate, note |
| `remove_unavailability` | talentId |
| `edit_talent`           | talentId, field (name, type, divisionId, isExternal, reach, reachTrend, bio, energyLevel, energyType, communicationStyle, fee), value |
| `add_talent`            | name, type, divisionId, isExternal |
| `remove_talent`         | talentId |
| `add_project`           | title, type, parentId, description, status, startDate, endDate, brandId, budget, returningGuests, talents: list of {talentId, role} |
| `add_restriction`       | talentAId, talentBId, note |
| `remove_restriction`    | talentAId, talentBId |

The server turns each change into a Proposal (`data-model.md`): fills
`before` from Active Data, writes `summary`, sets `source` to
"AI, from text entered by the marketing team" and `origin: ai`. The
`edit_talent` changes of one answer for the same Talent become one
Proposal, accepted or dropped together, so that fields that depend on each
other (External and its Division) are checked together. A change
that points to a record that does not exist is dropped. For
`remove_unavailability` one Proposal is made per unavailability record of
that Talent that ends on or after today. Require an explicit, unrestricted
return to availability in the original text. For a standalone dated return, resolve the Talent
and explicit dates directly from the source. Draft only the intersection
with existing blocks from today onwards. A partial release is an edit.
Drop unclear dates and reject attempts to invert availability.

Examples (entered on 2026-12-13):

| Text | Expected |
|------|----------|
| "George Tănase nu este disponibil în următoarele două luni." | add_unavailability `tal_george_tanase`, 2026-12-13 to 2027-02-13 |
| "George Tănase e din nou disponibil." | remove_unavailability `tal_george_tanase` |
| "TALENT_C s-a mutat la divizia DIVISION_X." | edit_talent C, divisionId |
| "TALENT_C cere acum 8000 pe proiect." | edit_talent C, fee, 8000 |
| "A and D must not appear together, their managers are in dispute." | add_restriction A, D |
| "Ce mai faci?" | empty list |

## Job 3: Pitch

Input to the model: the Result Type; the members (name, type, division,
genres, audience segments, Platforms, skills, Persona fields, External or
not, and up to three selected Projects with title, type and Role). Count
up to two realized direct credits shared by the selected Talents toward
each participant's limit. Name each shared title once with the credited
roles. For a position, tell Pitch the assigned Talent and mandatory
positive Role, Skill, Genre and Platform criteria. Keep alternatives,
exclusions and history filters out of these assignment facts.
Prioritize the requested format and joint vocal work for music.
Fill remaining slots by format relevance and recency, with at most one
lineup per festival family for each member. Also include the
Anchor when there is one (kind, name; for a Talent the same fields as a
member, without the Projects; for a Project its type, description, Open
Roles and Platforms); the Fits Roles; the Reasons that apply, without
points, in two lists, each strongest first: those with at least half of
their points and those with fewer; the audience expansion; the Risks; the
Query's goal and projectType; the Platforms the idea may name; and the
language to write in. A Reason gives names, not counts: the Genres,
Audience Segments and Platforms in common, and for `connection` the
Connection Path with the names of its Talents and the titles of its
Projects. No bio, Reach, Fee or Budget is given.

For a **new video series with a fixed pair or trio**, use a shorter
creative brief. Keep the date, language, format, goal, permitted Platforms,
stage names, skills, persona and who has worked directly with whom. Use
recorded gender only for grammatical agreement. Omit
historical titles, ranking explanations, audience labels and the format
catalogue from this brief. Leave the full evidence on the card. Direct
work is no evidence of friendship or of what happens off camera.

Build one filmable episode around a decision, a reaction and a concrete
payoff. A contrast can be the reason to put these Talents together. Two
members may share an activity while a third changes how they play it.
A musician can bluff, coach or investigate. Avoid casting someone just to
supply background music, copying the setting of an old credit, or promising
an unspecified twist. Preserve explicit team requirements. A request for
another idea changes the interaction itself. A tone, duration or Platform
edit alone keeps the premise and the participants' parts. Vary the
starting point with the cast and date while preserving answer caching.
Retry recognizable copies of the previous game on another idea, and
reject internal brief labels in the output.

The app still asks for one Pitch. Compare alternative generation strategies
offline on warm local models before introducing additional calls. After
the Mac checks, run `npm run test:pitch -- --live --report=/private/path.jsonl`
with a new path outside the repository. Omit `--live` for a check of the
casts and formats without model calls. Compare the same lineups between
revisions, including uncached repeats and edits. Read the actual drafts
for variety, natural language, filmability and a payoff worth watching.

The Platforms the idea may name are the first of these that is not empty:
the Platforms of the Query that a member is on; the Platforms in common of
the `platform` Reason; the Platforms of the members; the Platforms of a
Talent or Project Anchor. When all four are empty the input says that
there is none, and the idea names no Platform.

A planned Project is a Project with status `proposed` or dated after
today. The Engine excludes it from direct collaboration history. The Pitch
input never gives it as work done. Among a member's recent Projects it is
marked as planned. In a Connection Path the two Talents "have worked
together" only on a Project that is not planned: when the Project of the
path is planned, the input names their most recent shared Project that is
not planned, if they have one, and gives the planned one as planned, at
distance 1 and at distance 2. For the `experience` Reason a Talent "has
done" a Project of the type only through a Project that is not planned; a
Talent with only a planned one is given as on a planned one. For the Risk
`recent_collaboration` on a planned Project the two Talents are given as
both on it, not as having worked together.

The output contains only `title` (at most 60 characters) and `text`
(2 to 5 sentences, at most 700 characters). The idea gives a concrete
format, what the members do and one of the Platforms the idea may name,
or no Platform when there is none. The Pitch ends with the idea and has
no next steps.

Checked before a Pitch is returned or kept; an answer that fails goes back
to the model once, like any other invalid output: the lengths above; the
2 to 5 sentences; no number that is not in the input; no word about money;
when there are Platforms the idea may name, `text` names at least one of
them; no name of a Platform (TV and Live included) or of another online
service that the input does not contain, read as a whole word: "YouTubers"
is not YouTube, and Live counts only when written as a Platform, with its
capital letter inside a sentence, not as the word "live"; no label of next
steps in the title or the text ("Next step:", "Pasul următor:").

The prompt must forbid: facts not in the input (the members are real
people: nothing the model knows about them from elsewhere), numbers not in
the input, Fees and Budgets, promises of success, names of people or brands
that are not in the input.

The in-memory cache uses Opportunity id, the Query as text, Data Version
and language. Concurrent requests share the same call. Keep only successful
answers. A failed request can be retried by reopening the card.

### Revising the idea

On an open card the team can ask for another version of the idea: one of
three ready requests ("Altă idee", "Mai îndrăzneț", "Într-un format
existent") or a request typed in (at most 200 characters). The input is
the same as above, plus the idea on screen (title and text) and the
request. The model writes a new version for the same people that does what
the request asks; every rule and check above still holds, and a request
that asks for something a rule forbids gets the rest done without it.

Revise the existing scene in place unless the team requests a new idea.
Keep the setup, individual actions, joke and payoff wherever compatible
with the change. A Platform edit changes distribution. A one-take edit
restages the action in real time. For a silent scene, “no dialogue” adds
a concrete visual reaction. Retry a verbatim body on a creative edit
through the existing validation retry. Keep title-only edits possible.
For history-based Pitches vary the setting and interaction by cast and
brief, and give both performers a decision that affects the outcome.

Each version retains the explicit requirements for the next revision of
that version. Derive them from team instructions in Romanian or English.
Never infer requirements from generated prose. Keep duration, Platform
choices and exclusions, and recognized creative instructions such as one
take, voiceover, singing, dialogue, audience, voting and improvisation.
An explicit new value replaces an older value for the same requirement.
Ordinary edits keep unrelated requirements, including an explicit request
for a funnier or more serious tone. A request for another idea starts a
new premise and clears the previous version's edits and pinned notes.
Restore the original search requirements, cast and format before applying
any new directions in that request. Keep earlier versions intact.
Resolve conflicting
instructions in the same request before making a model call. The team can
also pin a custom direction. Pass it as creative guidance, with no claim
that the app can verify arbitrary wording.

A named Platform or service replaces the default choices. Exclude services
the team rules out from both title and text. If none of the allowed
Platforms remain, write without a Platform. Supply the active requirements
on each revision and check recognizable violations alongside the usual
Pitch validation. A failed revision leaves the previous version intact.
Revisions are never cached. Keep versions for the current card in memory.

## Waiting and recovery

A gateway HTML page or an unreadable provider envelope is `ai_unreachable`,
even with HTTP 200. Never use a validation retry for a transport failure.
Keep the existing single correction for invalid model output inside a valid
envelope. A user retry is a separate submission to the selected provider.

When the current page reports `preparing`, show local preparation and
poll the page lease every 2.5 seconds until ready. Hold a submission for
at most 90 seconds during this wait. Send it once when ready. Stop the
wait if the lease ends or fails. Keep the existing server preparation
path for a worker that restarts after the page was ready.
Bound the browser request, including reading its body, to 90 seconds
after submission to the API. Keep the provider's configured response
timeout. Treat HTTP 408, 504 and 524 without an API error as timeouts.
A stopped browser request may still complete on the server. Discard its
result without affecting other callers or switching provider.

## In the interface

- Every AI result is requested only when the AI Switch is on.
- The answer to a question is Filter Chips and cards. No model text is
  shown except the Pitch.
- While waiting: a thin progress line, no fake typing.
- The Pitch is always shown with the label `card.aiLabel`.
- On any `ai_*` error: the translated message, and everything else on the
  screen keeps working.

## Done means

1. All example rows above produce the expected result on the chosen local
   model and on the hosted model.
2. With the model server stopped, a request that needs a model call gives
   `ai_unreachable` within `AI_TIMEOUT_MS` and no crash.
3. A model answer wrapped in a code fence or preceded by a `<think>` block
   is accepted.
4. Searching the code for the model URL variables finds them in the model
   client only.

## Connection preferences

Interpret handles an explicit ranking clause such as “prefer colaborări noi”
or “prefer proven chemistry” separately from the casting request. A standalone
preference refines the current ranked Query. Keep the preference on unrelated
refinements and reset it for a new search or Facts. “Only previous collaborators”
and “never worked together” remain eligibility constraints. An audience goal
does not select a connection preference. In an individual search for a
Talent, “nu vreau colaboratori noi”, “nu prefer colaboratori noi” and
“I don't prefer new collaborators” require past direct collaboration
(`worked_before`). This also applies to a follow-up.

## Casting groups

A host and a guest need two different people, even without the word
“group”. “Two guests with at least one credit” requires a credit for
each guest. “At least one guest must have a credit” is a member count.
Use distinct positions for “one … the other” and independent minima for
“at least one … and at least one …”. Keep common requirements in both
cases. A trap artist who sings live and a comedy creator on TikTok need
two separate positions. Require the respective Genre plus Skill or
Platform. Only add a Talent Type when the question specifies the job.

## Historical questions

Interpret writes intent, condition, positions, groupConditions, profile, roleSlots and unverified as in query-spec.md. Distinguish listing known evidence from casting, and historical periods from future availability. Never use stand-ins for missing history. Copy unverifiable criteria verbatim for a localized notice. For a quantified subset of a group put the criterion in groupConditions only. “Unul să” and “one must” require at least one, while “doar unul” and “only one” require exactly one. Count historical credits inside the condition and members outside it. A changed list replaces the earlier list. Use positions for distinct people such as “one … the other” or two separately described profiles. Independent minimum counts may overlap. Only proposed partners satisfy positions and member counts. Preserve each position on refinement unless changed. Clear positions and group conditions on a new Anchor or when leaving groups and ideas. Refinements replace the full condition when changed. Pitch can use only realized credits as prior work and must respect assigned Roles.

### Out of scope

Interpret can return `{"outOfScope":true}` instead of fields, even during a
refinement, or one of these reasons in place of `true`: `selection`,
`idea_request`, `price`, `plan`, `popularity`, `chat`, `campaign_brief`,
`missing_credits`, `pair_history`, `feasibility`.
`campaign_brief` is a request for people for a campaign with no brand,
audience or platform. The model gives the reason; the server does not look
for such requests in the words of the question. An empty interpretation of a new
question also fails closed. Never repurpose a request for a different task
as casting. A related search with an unverifiable filter still uses
`unverified`. Only the Interface supplies the wording. The server adds
`nearest` by fixed rules, never from the model, with at least one result except when choosing a count unit:
- `price` with a named Talent: who they worked with and their songs;
- `chat` gives three fixed demo questions.
- `opponent_fit` or `pair_fit` offers the documented relationship for two named Talents
  when there is evidence, including a common collaborator.

For placement in existing Projects ("În ce proiect îl putem pune pe X?",
"Where would X fit?") write `projects` and the named Talent Anchor.
For two or three named Talents joining together, use the first as Anchor
and put the others in additionalTalentIds. Preserve the complete set on
refinements. Clear it for a new subject or another Result Type. Preserve dates and explicit type or Role. Requests for partners still use
people or groups. Never select a Project as an answer. Missing or unknown
Talent is a refusal, never a stand-in. For Pitch validate the complete
Opportunity by rerunning the Engine, then describe its Project as the
Project Anchor with all fixed Talents as Candidates.

### Project Ideas

For a new idea together, including a duet, preserve two or three named
Talents with the same Anchor and additionalTalentIds convention. Keep all
names on refinements. Exclude historical references and exclusions from
the group. Decline partial or ambiguous lists. Derive initial creative
requirements from the brief using the Pitch revision vocabulary, and
retain them on follow-ups. For an explicit request outside music use
nonMusic. Pitch must name and give each member a distinct contribution,
including on revisions. Retry omissions.

For an explicit new concept with a named Talent use `ideas`, keeping the
requested type (an unspecified new show is a video series). Leave format
selection to the Engine when none is requested. Asking who could join a
Talent for a song still requests people. Pitch writes a new concept only
for the verified group and resolved type, including on revisions. Existing
catalogue formats are excluded as destinations for an idea. A user asking
for a plan, lyrics or a script still gets the out-of-scope warning.

For new music and stage concepts, describe a specific scene or sound
that depends on the named participants and their documented skills. Use a credited
acting skill to suggest a dramatic scene, or stage a performance in
response to the music. Keep distribution secondary and avoid audience claims. A concert is a
stage performance, a song is an audio concept, and a music video needs a
visual story. Retry obvious format errors such as a recurring episode
premise for a live show or video-production directions for a song.
Audience Segments are editorial descriptions. Retry explicit claims
about an existing following based on those labels.
For critical local model checks, read the output against the original
brief, the chosen participants, their credits, the requested format and
the quality of the idea in the requested language. Check for repetition
across related briefs as well as schema and filter accuracy.

### Checks before presenting a search

Asking for a list of past Projects is different from asking who took part.
The model writes a request for Project titles, counts or a relationship as
`projectFacts`. Keep Project facts distinct from casting. Preserve the
subjects when refining a Project list by year or kind. A name that fits
several Talents is refused with `clarify` before the model call.

The server does not read phrases of the question to answer it or refuse it
before the model call. It checks the model's answer against the data:
ids that exist, names that are in the question, a numbered episode, the same
people after a retry. Some corrections of the model's answer still read the
question (films, rosters, counts, group sizes). For a complete first-song request with an unresolved partner, ask for
the participant's name before calling the model. For a campaign with
only an unknown Brand and an unknown excluded Talent, ask for targeting
immediately. Identify both missing names and keep the original question
editable. Leave qualified briefs to Interpret. Two other exceptions remain
until the team resolves
[decision D9](../../pregatire/PREDARE.md#7-decizii-deschise). The model may not write
`pairHistory` or `connectionPreference`.

After the model call, check that the requested claim can be verified.
An ordinal member replacement requires a selected result. Interpret
receives only a Query. Enforce `selection` even when the model offers a
filter instead. Ask handles a chosen card locally, without another model
call. Never infer the members of a card from the search.

Only the server sets the following reasons.

- `missing_podcast` asks which show the user means for past appearances on
  an unnamed or unknown podcast. Keep the question editable. Never substitute
  the Talent's entire episode history. General episode lookups still work.
- `missing_context` pauses a reference to a previous list (“among them”,
  “dintre ei”) or an isolated “in the same episode” when the search it
  refers to is missing. Do not offer a catalogue-wide alternative.
  With a current list, require a refinement for “among them”. If the
  model loses the prior scope, ask for clarification.

- `producer_absence` pauses a search for songs without a producer. An
  incomplete credit list cannot establish absence. A question about who
  produced a recording still uses the available audio credits.
- `live_performance` pauses a question about singing live together.
  A recording, shared billing or a Skill cannot prove a live duet. Keep
  casting and live singing Skill questions separate. Explain the missing
  setlists and per-song live credits.
- `opponent_fit` pauses an assessment of prospective opponents. Prior
  opponents still use `pair_history`. General compatibility uses `pair_fit`.
  Explain the limitation before offering any relationship search.
- `campaign_target` requests targeting for a budgeted campaign.
- `experience_measure` asks for a measurable criterion when a superlative
  about experience is mistaken for a request about popularity. A Skill
  alone does not establish who has the most experience.
- `guest_credits` asks how to distribute an ambiguous song and video
  requirement between two guests. Offer both credits for each guest, or
  a song credit for one and a music video credit for the other. Respect
  an explicit distribution without asking again.
- `collaboration_unit` asks whether to count shared Projects or distinct
  collaborators for an ambiguous count. Return both factual Queries with
  the same bounds, including zero for a maximum alone. Respect explicit
  units. Use `collaborator_count` to clarify an unsupported partner count.
  Appearance counts allow solo credits. Recover a complete, unqualified
  count or year question when mistaken for a campaign brief.

A question about what two named Talents did together or how they are linked
is `projectFacts` with both Talents and kind
`relationship`. When it names a kind ("ce piese") or a date, use that kind,
because `relationship` takes neither. A request for an idea or a placement
with the same two stays `ideas` or `projects`. When the model answers
`selection` but the question names exactly two Talents by their catalogue
names, the server gives their `relationship` for a factual request only.

"Never appeared in a podcast" excludes every Role, the host included,
unless the question names the Role. A podcast is a Project with the
podcast/interview Genre, or a Project under one. The model writes that
Genre inside the history test and the server replaces it with the podcasts
of the catalogue.

For a guest lookup by host name, accept any podcast hosted by that Talent.
Require a guest credit and a host or co-host credit for the named Talent
on the same episode. Apply this test for each requested host, preserving
AND and OR. A named show limits the search to that show. A series roster
or a compilation cannot establish the shared episode.

For episode counts and individual episodes, hosting includes host and
co-host credits. Main host means host only. An explicit co-host request
uses only co-host credits. Shared episode history includes finished and
started active episodes unless a status is explicitly requested.

A question about who appeared in a numbered episode lists Talents. Check
the number, season when given, and show against the catalogue. A number
alone must identify one episode. Ask for clarification if the reference
is ambiguous or missing. Use the episode credits for the requested Role
(guest, or host including co-host). With no Role, include everyone credited.
If the model puts the identified episode in the Project list field, move
it to a history condition and retain the other requested filters.

Check names against the ids resolved from the question, never against the
words of a name list. A group count that differs from the question is not
an error. A placement requires one to three
identifiable Talents. An idea also accepts one to three. Decline ambiguous new versus
existing requests, partial groups or an unsupported answer shape. Do not lose the constraints
of a refinement. Use the same rule for a model returning an incompatible
search in response to an explicit placement or new concept request.

For new ranked searches represent a single positive profile field using
the corresponding list filter when it has no other value. Group size alone
does not limit the number of groups. A separate number of options still
sets the limit. No normalization of complex conditions or manual Queries.

Interpret writes the type of an idea only when the question asks for one.
Reject a model-selected Talent when the name was not supplied by the user
or inherited from a refinement.

### Role-specific collaborations

Interpret distinguishes performing together from production and direction.
For “artists who sang a song with X”, require finished song or music video
credits with both performers in lead or featured Roles. Accept any Talent
Type unless the user specifically asks for singers. For “find artists with
two songs already released”, require singers with at least two finished
lead or featured song or music video credits. “For X” names the ranking
Anchor. Require X on a credit only when the question asks for joint work.
For “who was credited as lead artist on a song?”, use the lead Role
on the recording regardless of Talent Type. Keep explicit singer filters.
For factual questions about a producer and a named performer, bind their
Roles to the same song or music video. An explicit exclusion of joint vocals
is a separate absence condition. For ranked pairs, use pairHistory. Keep
unrelated refinements and connection preferences independent. Use credited
titles and Roles in Pitch and avoid treating absent evidence as a first-ever
collaboration.

Recognize explicit gender requests such as “o artistă” and “a female
singer” as eligibility criteria. Generic plural words like “artiști” do
not constrain gender. Do not ask the model to infer personal attributes.
Accept a gender criterion from the model only with `genderWord`, a word
written in the question that is not part of a name ("artiste", "femei",
"bărbați", "women"). Without it the answer goes back to the model.
"Cineva" and "someone" ask for individual options.

Treat a first song together as a request for a new performance pairing.
Keep any explicit casting criterion. A bare duo or trio request asks for
a group, including when it expresses a chemistry preference. A shared
performance with no shared podcast uses both pair requirements. Pause if
another qualifier cannot be accounted for.

The server binds a historical year or range to the shared activity it
qualifies. “Sang together in 2025” permits other years. “Only in 2025”
rules out other years too. “Sang together but did not do a podcast together
in 2025” dates only the podcast exclusion. A date-only refinement needs a
single identifiable rule. Pause with `pair_period` if the dated pair request
cannot be expressed reliably. Never substitute two individual histories.
Pitch must limit any absence statement to the requested period.

A question about how two
Talents know each other uses documented relationship evidence only,
without inferring personal acquaintance from event billing.

Check the requested song format on ranked cards and revisions as well as
ideas. Keep the Pitch about the song even when naming a platform. Do not
invent prior recordings or an unfinished collaboration.
Retry a Pitch written in Romanian for an English request. Allow Romanian
stage names and Project titles in an English Pitch.

### Data changes during generation

Recheck the Data Version after Interpret, including cache hits. On a
change, interpret again against the new snapshot, up to three attempts.
Existing IDs can now mean something different. Reject a Pitch if the
version changes while the model writes it, just as for a stale input.

Use the full Talent name and both parts of a parenthesized stage name
for lookup. Normalize case, accents, hyphens and apostrophes. Prefer the
longest whole mention and request clarification on a shared alias.
A follow-up excluding named Talents adds to prior exclusions. Keep all
other requirements, including conditions on a group or position. Never
silently exclude an Anchor or remove a fixed participant.

For each participant, including a Talent Anchor, prioritize individual
credits that satisfy the requested history, role and format. Keep shared
work separate. Give realized examples precedence over plans. Vary the
lyrical structure or group activity across fresh concepts. Preserve the
premise on targeted edits and avoid repeating it on another idea.

In the shared Interpret and Extract lists, group Projects by type and
write the type once in each section header. Retain every ID and title.
Keep the lists independent of the question for prompt caching.

For a new factual question asking who appears in a Project's programmes,
the unqualified roster includes External Talents. Only restrict it when
the user asks for an internal roster. Keep the existing scope on refinement.

When a fresh question asks who has specific Skills or experience, return
factual evidence for all qualifying Talents. Keep explicit requests for
a recommendation, a ranking or a casting in ranking mode.

After a factual history answer, a complete new question starting with
“Acum cine are experiență în …” or “Now who has … experience?” starts
fresh. Omit the previous history from the model input in that case.
Keep the context when the question refers to the previous list or
explicitly adds a requirement.

### Film appearances and acting experience

For Talent history use `video_series` for participation in a video series,
including through its episodes. Use `episode` only for an episode request.
Write different experiences as separate tests under `and`. Only when the
question explicitly asks for both in the same Project set `sameProject: true`
on that group. For adventure reality competition plus a series, use the
competition Skill and a series history test. Check both requirements after
Interpret and retain the distinction on refinements.

For “who appeared in films?” use realized film history with cast Roles
(lead, featured or guest). For an unqualified standalone question such
as “Who acted in films?”, use those Roles even when the model gives an
invalid Role like “actor”. Preserve narrower billing, dates, counts and
Boolean conditions. Count distinct Projects. A Skill or a crew credit
alone cannot establish an appearance. Keep explicit profile Skill lookups
and general film production or directing questions separate.

For an individual casting request for acting experience, accept Acting,
Film cast experience or realized film cast history. When the request
specifies film acting, use Film cast experience or film cast history.
Explicit past appearances still require the credit. These are eligibility
conditions and do not change scoring.
