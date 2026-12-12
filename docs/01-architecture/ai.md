# AI

Three jobs, one model client, two providers. The model receives lists in
the prompt and returns JSON. It is not given tools to call.

## Settings (`.env.local`)

| Variable          | Meaning |
|-------------------|---------|
| `MODEL_PROVIDER`  | `local` or `hosted` |
| `LOCAL_BASE_URL`  | Base URL of the local server for Interpret, ending in `/v1` |
| `LOCAL_MODEL`     | Model for Interpret, as the local server knows it |
| `LOCAL_FAST_BASE_URL` | Base URL of the local server for Pitch and Extract; empty means `LOCAL_BASE_URL` |
| `LOCAL_FAST_MODEL` | Model for Pitch and Extract; empty means `LOCAL_MODEL` |
| `LOCAL_API_KEY`   | Optional |
| `HOSTED_BASE_URL` | Base URL of the hosted provider's OpenAI-compatible API |
| `HOSTED_MODEL`    | Model name |
| `HOSTED_API_KEY`  | Required when provider is `hosted` |
| `AI_TIMEOUT_MS`   | Default 20000 |
| `INTERPRET_RESPONSE_CACHE` | Set to `true` to reuse completed Interpret answers. Defaults to `false`. Restart the app after changing it. |

Switching provider means changing `MODEL_PROVIDER` and restarting. No code
depends on which provider is active.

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
   message; a second failure is `ai_invalid_output`;
6. logs provider, model, job name, duration and outcome. Never logs keys.

Temperature: 0 for Interpret and Extract, 0.7 for Pitch.

## What every prompt must contain

Prompts are written during the event. Each one must contain:
1. the job in one sentence and "answer with one JSON object only";
2. the exact output fields and allowed values;
3. the instruction to use only ids from the lists provided;
4. today's date, and for Interpret and Extract a ready-made table of
   periods so the model copies dates instead of calculating them: this
   month, next month, next 2 months, next 3 months, this year, next year
   (each with start and end date);
5. two solved examples, one Romanian and one English.

The period table: "this month", "next month", "this year" and "next year"
are whole calendar months and years; "next 2 months" and "next 3 months"
run from today to the same day of the month 2 or 3 months later, or to the
last day of that month when it has no such day.

## Job 1: Interpret

Input to the model: the question; lists of Talents (id, name), Projects
(id, title, type), Brands (id, name), Divisions, Genres, Audience Segments
and Skills (id, both names); the allowed values of TalentType, ProjectType,
Role, Platform, EnergyLevel and CommunicationStyle; the period table.

Output from the model: any subset of the Query fields, plus `unknownNames`
(names in the question that match no Talent, Project or Brand).

The model chooses the Anchor: the one thing the question starts from. A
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
- The Anchor is not repeated in a filter: a Genre Anchor is not also in
  `genreIds`, a Segment Anchor is not also in `audienceSegmentIds`.
- A named time ("luna viitoare", "next month") always gives a period.
- `talentTypes` only when the question names the kind of person. A
  Skill, a Platform, a Role or a Project Type is not a Talent Type: "can
  sing live" is a Skill, "on TikTok" is a Platform, "comedians" is a Role,
  "for a song" is a Project Type.
- `limit` only when the question asks for a number of results. "Three
  people who ..." with no Anchor is one group of 3 (`groupSize`), and so
  is a number of people asked for together for a Project Anchor.
- A name in `unknownNames` is never the Anchor.

After validation the server fills defaults, checks the rules of
`query-spec.md`, and returns the Query. If the rules fail, that counts as a
validation failure (step 5 of the client).

Each question is a fresh search. The model is not given the previous
question or the previous Query.

By default, submitting a question again after the previous answer has
finished makes a fresh model call. Only `INTERPRET_RESPONSE_CACHE=true`
enables reuse of completed answers. Each app server process then keeps
up to 200 validated Interpret answers (Query and warnings) in memory,
evicting the least recently used first. This setting leaves the Model
Provider's prompt cache and the Pitch cache unchanged.

With either setting, concurrent requests with the same inputs share one
model call, including any validation retry. Both sharing and reuse require
the same question after trimming, today's date, Data Version, exact system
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
| "Pe cine putem propune pentru o campanie Brizzo Fizz, fără externi?" | anchor brand `brd_brizzo_fizz`, people, includeExternal false |
| "Who reaches the Romanian diaspora and is active on TikTok?" | anchor segment `seg_diaspora_romanian`, people, platforms [tiktok] |
| "Arată-mi producători care au mai lucrat cu TALENT_A" | anchor talent A, people, talentTypes [producer], collaboration worked_before |
| "Cine se potrivește cu TALENT_A pentru un videoclip, dar nu TALENT_D, cu buget 10000?" | anchor talent A, people, projectType music_video, excludeTalentIds [D], budget 10000 |
| "Who should Xyz Unknown work with?" | unknownNames ["Xyz Unknown"], no anchor |
| "Ce pereche de invitați s-ar potrivi la Testul Poligraf?" | anchor project `prj_testul_poligraf`, groups, groupSize 2, roles [guest] |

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
that Talent that ends on or after today.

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
not, and their three most recent Projects: title, type and Role); the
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

The Platforms the idea may name are the first of these that is not empty:
the Platforms of the Query that a member is on; the Platforms in common of
the `platform` Reason; the Platforms of the members; the Platforms of a
Talent or Project Anchor. When all four are empty the input says that
there is none, and the idea names no Platform.

A planned Project is a Project with status `proposed` or dated after
today. The Engine counts it as a shared Project (`engine.md`); the Pitch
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

Output: `title` (at most 60 characters), `text` (2 or 3 sentences, at most
400 characters: why these people, then one concrete idea, a format and one
of the Platforms the idea may name, or no Platform when there is none).
Nothing else: the Pitch has no next steps, and the text ends with the
idea.

Checked before a Pitch is returned or kept; an answer that fails goes back
to the model once, like any other invalid output: the lengths above; the
2 or 3 sentences; no number that is not in the input; no word about money;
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

Cache: in memory, keyed by Opportunity id + the Query as text + Data
Version + language.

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
