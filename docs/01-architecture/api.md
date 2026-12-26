# API

All endpoints are under `/api`, take and return JSON, and validate input
with Zod. Field shapes not spelled out here are in `data-model.md`,
`query-spec.md` and `engine.md`.

## Errors

Every error response has this body and nothing else:

    error:
      code: one of the codes below
      message: English text for developers (never shown to users)

| Code | HTTP | When |
|------|------|------|
| `invalid_request`   | 400 | Body or Query breaks a rule |
| `hosted_denied`     | 403 | Incorrect or missing hosted password |
| `hosted_limited`    | 429 | Too many failed attempts in one minute |
| `hosted_disabled`   | 503 | Hosted access password is unset |
| `not_found`         | 404 | Unknown id |
| `already_decided`   | 409 | Proposal is not pending |
| `proposal_stale`    | 409 | Target record no longer exists |
| `ai_unreachable`    | 502 | Model Provider did not answer |
| `ai_invalid_output` | 502 | Model output failed validation twice (Extract, Pitch) |
| `ai_timeout`        | 504 | No answer within the time limit |
| `internal`          | 500 | Anything else |

The Interface shows the translated text for `errors.{code}`.

## Endpoints

**GET /api/meta**
Returns what the filters and the Anchor select need: `dataVersion`;
`talents` (id, name, type, divisionId, isExternal, reach); `projects` (id, title,
type, parentId, brandId, talentIds); `brands` (id, name, categoryId); `divisions` (id, name);
`genres`, `skills` and `brandCategories` (id, nameRo, nameEn);
`audienceSegments` (id, nameRo, nameEn, ageBand, geography, interestRo,
interestEn); `pendingProposalCount`.
For the Globe, each Project carries its nullable Brand id and the Talent ids
from project_talents in the same snapshot. No derived Connections are stored.
`divisions` come in the order of their ids, with `div_externi` last; the
Interface assigns longitude bands and Division colours in this order.

**POST /api/opportunities**
Body: `query` (may omit fields that have defaults).
Returns: `query` (complete, after defaults), `dataVersion`, `warnings`
(list of codes including `anchor_unavailable` and `campaign_history_unavailable`), `hidden` (`unavailable`,
`exclusivity`, `restriction`: three counts), `anchor` (null, or `type`,
`id`, `name`), `opportunities`. When the Query has a period, also
`availabilityKnown`: true when every Talent in `opportunities` has at
least one unavailability record.
A Project search can also include `capacity`. For a Project Anchor it
reports Open Role counts, any missing Role counts and whether an otherwise
eligible result was blocked. For named Talents it counts Projects excluded
for unknown or incompatible openings. An exploratory Opportunity can have
a `capacityWarning` of `unknown`, `alternatives` or `unmatched`. The latter
two are ineligible for Pitch.
`anchor.name` is the name of the Talent or the Brand, the title of the
Project, and `nameRo` for a Genre or Audience Segment Anchor.
Each Opportunity: `id`, `score`, `members`, `fitsRoles`, `reasons`,
`connectionPaths`, `audienceExpansion`, `risks`, `unknowns`, as defined in
`engine.md` step 5. With Result Type `people`, `members` has one item.
With `groups` and a Project Anchor an Opportunity also has
`memberFitsRoles` (per member: `talentId`, `roles`); no other Opportunity
has that field.
Each member: id, name, type, divisionId, divisionName, isExternal, reach,
reachTrend, energyLevel, energyType, communicationStyle, fee.

Talent history and factual credits can carry `appearanceOnly` with value
`series_guest` or `compilation`. Show the distinction alongside the credit.
Keep the full Project roster on the Project page. Talent history lists no
co-participants for these credits and collaborators count only strong links.

**GET /api/talents/{id}**
Returns the Talent with all its fields and: division, genres, audience
segments, skills, roles, platforms, `projects` (id, title, type, parentId,
startDate, endDate, status, role, brand, `otherTalents`: id and name,
source, updatedAt), `brandsWorkedWith` (id, name, categoryId, project
count), `collaborators` (id, name, shared project count),
`exclusivities`, `restrictions`, `unavailability`, and `pendingProposals`
that target this Talent. Every (S) record includes `source` and
`updatedAt`. A Brand in `brandsWorkedWith` and in `exclusivities` also
has `category` (id, nameRo, nameEn).

**GET /api/projects/{id}**
Returns the Project with all its fields and: `parent` (id, title),
`children` (id, title, type, startDate, status), brand, genres, audience
segments, platforms, required skills, `openRoles` (role, count), `talents`
(id, name, role, isExternal, and the `source` and `updatedAt` of the
Talent), `source`, `updatedAt`.

**GET /api/brands/{id}**
Returns the Brand with: category, audience segments, `projects` (id,
title, type, startDate, status), `talents` (id, name, project count:
everyone on those Projects), `exclusivities` held by this Brand (talent id
and name, dates), `source`, `updatedAt`.

In these three endpoints every list item that is itself an (S) record
includes `source` and `updatedAt`; a Project's `children` and a Brand's
`projects` also include `endDate`.

**GET /api/proposals?status=pending|decided**
Returns `proposals`, newest first. `decided` means approved or rejected.

**POST /api/proposals**
Body: `action`, `entity`, `recordId`, `after`, `source`, `reason`, and
optionally `language` (`ro` or `en`, default `ro`): the language of the
`summary`.
The server fills `before` from Active Data, writes `summary`, sets
`origin: form`, `status: pending`. Returns the Proposal.

**POST /api/proposals/{id}/decision**
Body: `decision` (`approve` or `reject`), optional `after` (the edited
values, only with `approve`), optional `language` as above, for the
`summary` written again from edited values.
Returns the Proposal and the new `dataVersion`.

**POST /api/ai/interpret**
Body: `text` (1 to 500 characters), `language` (`ro` or `en`), and
optionally `current`: the complete Query on screen, which the question may
refine (`ai.md`). A `current` naming an id not in Active Data is refused
with `invalid_request`.
Returns: `query` (complete), `warnings`: a list, each with `params.name`:
`code: unknown_name` for names the model could not match to a Talent,
Project or Brand; `code: stand_in` when the Anchor stands in for the name
the question starts from; `code: unknown_start` when the question starts
from a name the model does not know (the Interface then does not run the
Query). Also returns `notApplied`, up to 5 exact excerpts of the question
that could not become a Filter, and `nearest`, up to 3 complete Queries
offered with an `out_of_scope` warning. Both are lists, empty by default.

**POST /api/ai/extract**
Body: `text` (1 to 4000 characters), `language`.
Returns: `proposals`, already stored as pending with `origin: ai`. An empty
list is a valid answer.

**POST /api/ai/pitch**
Body: `opportunity` (as returned by `/api/opportunities`), `query`,
`dataVersion`, `language`, and optionally `revise`: `idea` (the `title`
and `text` on screen) and `request` (1 to 200 characters) for a new
version of the idea (`ai.md`, revising the idea); a revision is never
cached.
The optional `revise.constraints` list contains the requirements retained
from the displayed version after manual edits. The server validates and
merges these with the request. “Another idea” discards the previous
version's edits, restores the Query's initial ideaConstraints and then
applies any new directions. Contradictions return `invalid_request`
before generation. The response includes `pitch` with `title` and `text`,
`cached` (boolean) and, for revisions, the resulting `constraints` list.
Each entry records a Platform choice or exclusion, a duration, a creative
requirement or a team note. Neither versions nor requirements enter Active Data.
A `dataVersion` that is not the current Data Version is refused with
`invalid_request`: the Pitch is written from the Reasons and Risks of the
Opportunity sent, so the Interface runs the Query again first. A member of
the Opportunity that is no longer a Talent in Active Data is `not_found`.

**GET and POST /api/ai/provider**

GET returns the effective `provider` and, for `hosted`, the remaining
`expiresInMs`. POST accepts JSON with `provider: local` to clear the
choice or `provider: hosted` and `password` to unlock it. Only a correct
password issues a signed eight-hour HttpOnly session cookie, with SameSite
Strict and Secure over HTTPS. Failed attempts never set a cookie. Limit
repeated failures per client within a server instance. Confirm the choice
with GET after POST. Neither endpoint contacts a model or the Store.

**POST /api/ai/prepare**

Accept only same-site JSON with exactly `page` set to `/app` or
`/app/edit`. The app sends this on entry, on return to a tab and once
per minute while Local AI is enabled. Return `{state}` with `ready`,
`preparing` or `disabled`. Verify the provider cookie before reading
the Store. Hosted and disabled configurations do no work. The server
chooses the jobs and builds their system messages from Active Data and
today's date. Clients cannot supply a model, prompt or timeout.
Failures use the normal error body. The next heartbeat can retry.

**GET /api/ai/status**
Returns `provider` (`local` or `hosted`), `model`, `reachable` (boolean),
`latencyMs` for the model of Interpret, and `fastModel`, `fastReachable`,
`fastLatencyMs` for the model of Pitch and Extract. Makes one minimal call
to each model; when both settings name the same server and model, one
call, and the fast fields repeat it. For a model that does not answer,
`reachable` is false and `latencyMs` is null; a model whose settings
cannot be used (`ai.md`, the model client, step 2) counts as one that does
not answer. An unusable `AI_TIMEOUT_MS` gives the error `ai_unreachable`.

## Done means

1. Every endpoint rejects a wrong body with `invalid_request`.
2. `POST /api/opportunities` never calls the model.
3. After an approval, the next `POST /api/opportunities` reflects it.
4. Only the three AI jobs, `status` and Local preparation can contact
   a model. Preparation uses synthetic input and discards the output.
5. The three page endpoints return only values calculated from Active Data
   at the time of the request.

For `recording`, `projectFacts.recording` contains the projectId, startDate,
safe sources, performer Talent ids and credited names for music, lyrics and
unspecified writing. Only the single requested recording is returned.
The other arrays stay empty. No recording is returned for a non-musical
or unrealized Project.

For other Project facts, POST /api/opportunities returns empty opportunities and
`projectFacts`. The length of `credits` is the documented total. Each credit
identifies the Project, date, type, credited Talents and Roles, and safe
source links. Keep `lineups`, `archive` and `via` evidence outside that total.

For Talent facts, POST /api/opportunities returns empty opportunities and a facts array of talentId, qualifying skillIds and audienceSegmentIds, and credits (projectId, role, startDate, type, lineup, sources and collaborators), newest first. Sources are HTTPS links from the Project. Collaborators include only the Talent ids and credited roles required by successful history conditions. Shared billing is labelled separately. Its length is the total. Group Opportunities can include assignments of talentId to role. For positions they include positionTalentIds in request order. Empty groups can carry a positionIssue with candidate counts, affected zero-based position indices, a reason and an optional criterion to reconsider. For groupConditions they include groupEvidence in rule order, with talentIds and unknownIds for each condition. A Query with unverified criteria returns no results. Pitch accepts ranked Opportunities only.

Interpret can return a single `out_of_scope` warning with empty params.
The accompanying Query is an inert placeholder paused by the original text.
Clients must ignore it and leave the current Query unchanged.

For `projects`, each Opportunity has `project` (id, title, type and
active or proposed status), and `profile` gives the resolved scoring profile. Its members are exactly the Talent Anchor and the additional fixed Talents.
The answer Anchor remains the first named Talent. No other Result Type has this field.

An `ideas` Opportunity contains `ideaType`, the resolved Project Type,
alongside the normal group fields. Pitch verifies that field too.
For automatic selection the answer also carries `ideaFormats`, up to two
ordered formats with type, count, lineup flag and the latest supporting
projectId, role and startDate. An empty array indicates the video series
fallback. Omit the array for explicit Project Types. For a fixed group
each format includes supporters with talentId, count, projectId, role and
startDate for that tier. Count above them is the number of supporters.
Return the initial ideaConstraints with the Pitch as editable constraints.

The out_of_scope warning can include a `reason` in params, the Scope
Reason: `past_projects`, `one_talent`, `clarify`, `missing_episode`,
`missing_credits`, `selection`, `missing_context`, `missing_podcast`, `pair_history`, `pair_period`, `feasibility`, `capacity`,
`price`, `plan`, `popularity`, `chat`, `campaign_brief`, `idea_request`,
`opponent_fit`, `pair_fit`, `producer_absence`, `live_performance`,
`experience_measure`, `campaign_target`, `guest_credits`, `collaboration_unit` or `collaborator_count`.
Use `missing_podcast` for a missing podcast name in an appearance lookup.
Use `missing_context` when a follow-up has no prior list to reference.
Use `selection` for an ordinal member change without a selected card.
Both pause with the question in `unverified` and no `nearest` Queries.
For future opponents and general fit, `nearest` may offer an optional
relationship search. For `guest_credits`, return two ranked group Queries
in `nearest`. The first requires both a song and a music video for each
guest. The second assigns one credit type per guest.
For `collaboration_unit` return the Project count
Query followed by the distinct collaborator count Query. For
`campaign_target`, wait for targeting before returning a budgeted ranking.
No AI prose crosses this boundary.

An Opportunity for a ranked Query with pairHistory includes pairEvidence.
Each entry names the requirement kind, repeats its optional period and
contains the most recent qualifying Project credit for each applicable pair.
For a dated rule, a multi-day credit also includes `throughDate`, the last
recorded day of the Project up to today. An empty credits list represents a
satisfied exclusion. The server recomputes this evidence for Pitch validation.
