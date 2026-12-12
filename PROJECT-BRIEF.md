# Project brief (context for changing the docs)

Give this file, `AGENTS.md` and the whole `docs/` folder to an AI model when
you want the documentation changed. It records what was decided, why, and
how to change it safely.

Written: 7 December 2026.

## 1. Background

- Event: HACKSTAGE 2026, Bucharest, 12–13 December 2026, organised by
  Selly Media Network with Global Records Group partners.
- Challenge chosen: Tools for Artists & Talents.
- Team: Sergiu Lefter (team lead, software engineer: Next.js, TypeScript,
  React Native, Supabase/PostgreSQL, Python); a second developer with less
  experience and no access to frontier AI agents; a music producer who
  knows the label world, is non-technical and has no contract with the
  organiser or its affiliates.
- Idea accepted at registration: "Global Connect – AI Strategic Copilot",
  product brief v2.0 (knowledge graph, copilot, opportunity engine, human
  approval).

## 2. Rules of the event that shaped the design

1. All project code is written during the event. Idea, sketches and
   research may be prepared before. Hence: docs contain specifications,
   never files meant to be copied into the repository.
2. Names, images, voices, music and brands of artists or third parties
   may not be used without permission (rule 9.1). The organiser answered in
   writing on 8 December 2026: public information may be used to develop
   and demonstrate the app. Hence: real Talents and Projects from public
   information; fictional Brands; no images, voices or music; fields that
   are not public are empty or Demonstration Values, named in the
   presentation.
3. The venue is open non-stop; the team leaves for the night. Work done
   overnight counts as work during the event, at the venue or from home.
   Build time on site is Saturday 10:00–22:00; hand-in is Sunday
   10:00–11:00. The plan for the preliminaries uses the build hours up to
   18:30; work after the preliminaries, overnight included, serves only
   the final.
4. Preliminaries on Saturday 12 December from 20:00: jurors come to the
   tables, ask questions and want a short presentation (about 2 minutes;
   the length is not announced). About 380 teams compete; at most 11 are
   picked for a live demo of 4 minutes plus 3 minutes of questions.
5. Scoring: Impact 30%, Functionality 25%, Originality 20%, Applicability
   15%, Presentation 10%.
6. Using AI is required. AI-generated content must be marked as such.
7. The project description must list libraries, datasets, AI tools and what
   was AI-generated or AI-assisted.
8. Hardware other than laptops must be declared and needs approval to join
   the venue network. The two model machines stay at home.

## 3. Decisions, with reasons

| # | Decision | Reason |
|---|----------|--------|
| 1 | One view for everyone, no user roles, no login. A separate artist view (with Fees and Exclusivity hidden) is mentioned in the pitch only. | Team decision, 7 Dec: one interface to build. |
| 2 | Real Talents and Projects from public information, fictional Brands, Demonstration Values for fields that are not public; built by the team with AI help, checked by the producer. | Organiser's written answer of 8 Dec allows public information; real names make the demo concrete for the group's jurors; rule 9.1 names third-party brands, so Brands stay fictional. |
| 3 | The answer is cards and a Connection Path in words. Beside them, one spatial view, the Disc: sector = Division, ring = place in the list, centre = Anchor. No free-form graph, no 3D scene. | Built for non-technical people: every position has a fixed meaning and the cards stay the answer. The Disc and the dark console look were proven in the prototype and agreed by the team on 11 Dec. |
| 4 | The Ask screen is part chat, part search page: a Composer that opens when typed in; the answer is cards, with as little text as possible. Filter Chips stay; every filter can be set by hand (the common ones always visible, the rest behind "Filters"). AI Switch off = Manual Mode through the filters. | Team decision, 7 Dec; the user sees and corrects what the AI understood; product works without AI. |
| 5 | AI and filters produce the same Query object. AI-set filters show as editable Filter Chips. | One contract; the user sees and corrects what the AI understood. |
| 6 | The Engine is deterministic and contains no AI. | Explainable, testable, works with weak models. |
| 7 | Exactly three AI jobs: Interpret, Extract, Pitch. Others go to the roadmap. | Each AI feature can fail live. |
| 8 | Local models first, behind one endpoint; hosted model as tested fallback by settings change. | "Data stays in-house" pitch; home internet is a single point of failure. |
| 9 | No translation step; Romanian goes straight to the model. | Translation mangles names and adds a failure point. |
| 10 | Web only, responsive. No mobile app. | 12 build hours. |
| 11 | Interface in Romanian and English from the first hour, via translation files. | Cheap if done from the start. |
| 12 | Backtest is a stretch item, labelled as a method demo. Feedback loop is roadmap only. | A backtest on invented data proves nothing; feedback is invisible in 4 minutes. |
| 13 | A pre-recorded video is made, as last resort only. | Functionality is confirmed in the live demo. |
| 14 | The producer drives the live demo. | Shows a non-technical person can use it. |
| 15 | No written tasks. Work is agreed by voice and given to agents in conversation; both developers can work on any part. | The team's way of working. |
| 16 | Visual style: calm, clean, simple; nothing that looks "AI". | Team lead's requirement. |
| 17 | A search can start from anything: a Talent, a Project, a Brand, a Genre or an Audience Segment (the Anchor). | Team decision, 7 Dec; also covers "guests for a series" from the second product paper. |
| 18 | A result card is one Talent or a group of 2–3, depending on the question (Result Type). | Team decision, 7 Dec. |
| 19 | Data is three main kinds of record (Talents, Projects, Brands) with a `type` for sub-categories, plus the fields approved by the team: Persona, Skills, Roles, Platforms, Fee, Exclusivity, Trend, External; Project description, status, dates, Platforms, needed Skills, Open Roles, Audience Segments, Budget, Parent Project. | Team decision, 7 Dec. |
| 20 | Relationship lists (collaborated with, shares audience with, Brands worked with...) are calculated, never stored. Budget is on the Project, not the Brand. Trend is one value, not a history. | Stored copies go stale after each approval; a Brand's budget differs per campaign. |
| 21 | Everything in the data is linked to something (no orphans, one whole). Only shared direct credits defined in data-model.md are strong links; Genre, Audience, Division and the rest are weak links and never steps of a Connection Path. | Otherwise everyone is two steps from everyone and "unexpected connection" means nothing. |
| 22 | How new data affects results. Ranking: Skills, Roles, Platform (slightly), External or not (slightly). Blocks: Exclusivity with a competing Brand. Warns: Fees over Budget. Shown and filterable only: Persona. Shown only: Trend, description. | Team decision, 7 Dec; each ranked field costs build time. |
| 23 | Changes are typed in plain language on a separate Edit screen, not in the Composer. | Team decision, 7 Dec: asking never changes data. |
| 24 | The model is not given tools to call. Interpret fills a fixed Query; the Engine picks. | Local models are less reliable at tool calling; every extra round trip costs seconds; the lists fit in the prompt. Agent with tools is a roadmap item. |
| 25 | The preliminaries at 20:00 are the main deadline: freeze at 18:30, a 2-minute table version of the demo (steps 0, 1, 2, 4 and a closing sentence), scope split into "before 20:00" and "after 20:00" in `plan.md`. The Edit loop comes before `groups`. The backup video stays a last resort. | 380 teams for 11 places, chosen live at the tables: work after 20:00 counts only if selected. The table version is a subset of the full script, so it costs no extra build. The Edit loop closes the core loop and shows the data is live. |

## 4. Decisions made by the assistant, not explicitly confirmed

Check these; change them through section 6 if you disagree.

1. On the Edit screen a typed change still becomes a pending Proposal that
   someone approves on the same screen (Pending and History tabs). Anyone
   can approve. The team chose "a separate edit view" but not whether the
   approval step stays; it was kept because "AI proposes, humans approve"
   is a principle.
2. Each question is a fresh search. The model does not see the previous
   question, so follow-ups such as "now without X" are done with the
   chips, not by typing.
3. Baseline Engine score: eight components with max points 25/20/15/15/10/5/5/5
   (audience, connection, skills, roles, genre, experience, platform,
   home). Reach is no longer scored; it stays on cards and in the
   `reach_gap` Risk. A component the question does not use counts as half
   and is shown as "Not part of this question".
4. Result Type defaults: `people` when there is an Anchor, `groups` when
   there is none. People can also be requested without an Anchor. Groups allow a Project, Talent or no Anchor. The audience goal defaults to "similar" for a Project, Brand or
   Segment Anchor and to "balanced" otherwise.
5. With a Project Anchor, people already on that Project are not proposed;
   the Connection Path is measured to them (for a series: to its host).
6. An Exclusivity names the Brand that holds it (not only the category),
   so the Engine can tell the holder from its competitors.
7. `over_budget` is a Risk, not a block. The Query also has a `budget`
   field, so "under 10,000" can be typed.
8. The Engine returns how many people it removed as unavailable, under
   Exclusivity or restricted, and the screen shows that count.
9. Fixed value lists: TalentType (singer, youtuber, tiktoker, producer,
   actor, director, host); Role (lead, featured, host, co_host, guest,
   comedian, mentor, challenge_maker, producer, director); Platform
   (youtube, tiktok, instagram, tv, live); Energy Type (calm, playful,
   intense, warm); age bands and geography of Audience Segments.
10. Proposals still touch only: unavailability, talent, project,
    restriction. Exclusivity, Skills and other links change only through
    the Dataset.
11. Pages exist for Talents, Projects and Brands. A Genre or Audience
    Segment has no page; its name starts a search.
12. An Opportunity group is 2 or 3 Talents. Ranked results show at most 10 cards. Factual results include all qualifying Talents with pagination.
13. Card detail is a side panel on the Ask screen, not a separate page.
14. Stack: Next.js (App Router), TypeScript, Tailwind CSS, PostgreSQL on
    Neon, Drizzle ORM, Zod, Vitest; no component library; versions are the
    latest stable at install time and are recorded then.
15. Pages are client components that call the API routes.
16. Lookup names (genres, audience segments, skills, brand categories)
    exist in both languages; free text in the Dataset is Romanian only.
17. Dark theme only (a studio console). One font (starting choice
    Switzer). Colour means
    Division and nothing else; every glass, glow or motion effect carries
    information (`docs/02-ui/design-system.md`).
18. Model output is requested as JSON, validated, retried once, then fails
    with a visible message.
19. `plan.md` holds phases, build order and a reading map, not tasks. Its
    cut order now starts with whole Anchor kinds and pages.
20. The model list and version numbers are filled in by the team after
    testing (`05-ops/models.md`, `01-architecture/stack.md`).
21. The code and docs keep the name Talent; the interface says "People".

## 5. What exists

| Path | Content |
|------|---------|
| `AGENTS.md` | Always-on rules for coding agents |
| `docs/README.md` | Reading order, dependency map, change procedure |
| `docs/00-product/` | product, glossary, demo script |
| `docs/01-architecture/` | overview, stack, data model, query spec, engine, api, ai |
| `docs/02-ui/` | design system, i18n, four screen specs (ask, card detail, edit, pages) |
| `docs/03-data/` | dataset template |
| `docs/04-build/` | agent working procedure, build plan |
| `docs/05-ops/` | models, test set, risks, submission |

## 6. How to change something (instructions for the AI model)

1. Restate the requested change in one sentence and list every file it
   affects, using the dependency map in `docs/README.md`.
2. If the change conflicts with a rule in section 2 or with `product.md`
   sections 5, 6 or 8, say so and wait for confirmation.
3. Edit the source-of-truth file first, then every dependent file, so that
   no two files disagree. Never leave an old name or value behind: search
   all files for it.
4. Keep the style: short sentences, tables for fields, "Done means" lines
   that can be checked, no open decisions, glossary terms in Capitals.
5. If a term is added or renamed, update `glossary.md` first.
6. Add a row to the change log below.
7. Report: files changed, what changed in each, and anything you were
   unsure about.

## 7. Open items

- Organisers answered on 8 December that public information may be used.
  Not yet answered: whether they provide data, whether the Dataset may be
  prepared before the event.
- The scope now exceeds a comfortable 12 hours. The cut order in
  `plan.md` must be agreed by the team before the event.
- Differences with the second product paper still open: its 24-hour
  assumption (the plan uses 12), promoting under-used Talents, a minimum
  audience threshold, a "safer / more unexpected" control.
- Model choice for local and hosted providers.
- The producer still checks, against their sources: the three facts of
  the demo chain (George Tănase and Selly, Selly and Micutzu, George
  Tănase never with Micutzu or Cătălin Bordea), the start date of Testul
  Poligraf, six music credits whose label differs on the source page, and
  Killa Fonic at Beach, Please! 2026.

## 8. Change log

| Date | Change | Files |
|------|--------|-------|
| 2026-12-07 | First version | all |
| 2026-12-07 | Removed written tasks; plan.md now has build order and reading map | plan, agent-rules, AGENTS, risks, brief |
| 2026-12-07 | Team decisions of 7 Dec: one view, no roles; Composer with cards as the answer; Anchor of any kind; Result Type people or groups; new data schema (Persona, Skills, Roles, Platforms, Fee, Budget, Exclusivity, Parent Project, External); Graph rules; eight-part score; separate Edit screen; pages for Talent, Project, Brand; Artist view and Approvals screen removed | all except submission |
| 2026-12-08 | Real Talents and Projects from public information (organiser's answer of 8 Dec), fictional Brands, Demonstration Values; open items for non-public fields and Restrictions | brief, AGENTS, product, glossary, demo-script, ai, models, risks, submission, dataset-template |
| 2026-12-09 | Gaps found by the prototype: stack entries for the database driver, lint, build tooling and `tsx`; root configuration files that are allowed; `next.config.ts` settings that stop `next dev` writing into `AGENTS.md`; PostgreSQL settings in Docker; the `DATABASE_URL` value and `.env.example`; environment variables in the Scaffold reading map; each Risk at most once per compared pair; venue internet risk; the host is listed on every episode | stack, engine, plan, risks, data-model |
| 2026-12-09 | The venue is open non-stop; the team leaves for the night (section 2, rule 3). The 12 build hours do not change | brief |
| 2026-12-09 | Folder layout lists `CLAUDE.md` (imports `AGENTS.md` for Claude Code) and `.claude/` (Claude Code settings shared by the team) | stack |
| 2026-12-09 | Overnight work counts as work during the event, at the venue or from home (section 2, rule 3); open item closed; "written at the event" now reads "written during the event" | brief, product, ai |
| 2026-12-09 | Returning Guests: `returning_guests` on a `video_series`; with a series Anchor that does not have them, its past guests are not Candidates (not counted in `hidden`, not in the Team) | glossary, data-model, engine, ai, dataset-template, demo-script, pages |
| 2026-12-10 | Test set: the 20 Interpret questions (10 Romanian, 10 English) with expected Query fields; Extract and Pitch to follow | test-set, brief |
| 2026-12-10 | Interpret writes only the fields the question asks for: `groups` only when groups are asked for (a Talent Anchor alone gives `people`), the Anchor is not repeated in a filter, a named time gives a period, `talentTypes` only when the kind of person is named, `limit` only when a number of results is asked for, an unknown name is never the Anchor | ai, brief |
| 2026-12-11 | New design, proven in a prototype and agreed by the team: dark studio console, glass, light that follows the selection, colour = Division only, one font (starting choice Switzer); the Disc beside the result list; cards that answer who / why this one / what to check, with "Edge" (the Reason furthest above the list) and "Why first" (first card against the second); Fee estimate on the card; `motion` and `@paper-design/shaders-react` added to the stack; projector and frame-rate risks; the Disc in the build order and the cut order | brief, AGENTS, product, glossary, stack, design-system, disc, ask, card-detail, edit, plan, README, risks |
| 2026-12-12 | The real Dataset is written (`data/seed/`): 40 Talents, 83 Projects, 3 Divisions with `div_externi` for External Talents, no Restrictions; Demonstration Values for Fee, Budget, unavailability, Exclusivity, proposed Projects and Brands. Demo cast from the Engine's real ranking (S = A fost o Glumă, B = George Tănase, P = Selly, who is not a producer). Test set rewritten on real ids | brief, glossary, demo-script, dataset-template, test-set |
| 2026-12-12 | Preliminaries at 20:00 at the tables, about 380 teams (section 2, rules 3 and 4; decision 25): table version of the demo, freeze at 18:30, scope split before / after 20:00, checkpoints at 14:00 and 17:00, risks 21–24 with "Before the preliminaries" and "Between jurors", submission checklist before 19:30 | brief, demo-script, plan, risks, submission |
| 2026-12-12 | Two local models: the more accurate one for Interpret (`LOCAL_MODEL`), a faster one for Pitch and Extract (`LOCAL_FAST_MODEL`, `LOCAL_FAST_BASE_URL`); `/api/ai/status` reports both; Gemma 4 31B and 26B A4B, one server each; warm-up question after a server starts; teammates without access to the Mac reach both through a Tailscale Funnel address with a key | ai, api, models, brief |
| 2026-12-12 | `experience`: a Project with a Parent Project counts as a Project of the parent's type (an episode of a series, an edition of a festival), except the children of the Anchor Project. Found when the Engine was built: guests are only on episodes, so on the real Dataset the only Candidate with `video_series` experience was a host of another series, who tied B for first place in the step 1 Query | engine, brief |
| 2026-12-12 | Gaps in `engine.md` closed by the team lead while the Engine was built: an empty part of the Target is not set; the `hidden` counts are 0 with `anchor_unavailable`; with `groups` a Reason is applicable when its component applies to at least one pair; `recent_collaboration` covers `today` minus 365 days to `today`, both included, and no later Project; `brand_category_conflict` once per compared pair and Brand Category; `audience_missing` also for a Talent Anchor with no Audience Segment; `fee_missing` never for a Talent Anchor | engine, brief |
| 2026-12-12 | `groups`, accepted by the team lead after the Engine was built: `audience`, `genre` and `platform` do not apply to a pair when either Talent of the pair has none; `platform.params.sharedPlatforms` lists the Platforms common to all members | engine, brief |
| 2026-12-12 | Model client, answered by the team lead while it was built: for a model that does not answer, `/api/ai/status` returns `reachable` false and `latencyMs` null; settings that cannot be used (unknown provider, no base URL, no model, no hosted key, bad timeout) give `ai_unreachable` | api, ai, brief |
| 2026-12-12 | Endpoints, answered by the team lead before they were built: `anchor.name` is `nameRo` for a Genre or Audience Segment Anchor; today's date is the local date of the machine that runs the app, read once per request through one function; `divisions` in `/api/meta` come in the order of their ids, with `div_externi` last | api, overview, brief |
| 2026-12-12 | Period table of the prompts, answered by the team lead before Interpret was built: this month, next month, this year and next year are whole calendar months and years; next 2 and next 3 months run from today to the same day 2 or 3 months later, or to the last day of that month | ai, brief |
| 2026-12-12 | Pitch, answered by the team lead before it was built: a `dataVersion` that is not the current Data Version is refused with `invalid_request`; a member that is no longer a Talent is `not_found` | api, brief |
| 2026-12-12 | Proposals, answered by the team lead before they were built: `POST /api/proposals` and the decision endpoint take an optional `language` (default `ro`) for the `summary`; a Proposal that Active Data no longer allows (an `add` whose Talent, Parent Project or Brand is gone, a Talent name taken meanwhile) stops with `proposal_stale` | api, data-model, brief |
| 2026-12-12 | Proposals, answered by the team lead after review: a Proposal is accepted and applied only when Active Data after it still keeps the record rules and Graph rules 1 and 2; a Talent added by a Proposal may have no Genre, Audience Segment or Project yet | data-model, brief |
| 2026-12-12 | Extract, answered by the team lead after review: the `edit_talent` changes of one answer for the same Talent become one Proposal, accepted or dropped together | ai, brief |
| 2026-12-12 | Page endpoints, answered by the team lead before they were built: every list item that is itself an (S) record includes `source` and `updatedAt`; a Project's `children` and a Brand's `projects` also include `endDate` | api, brief |
| 2026-12-12 | Page endpoints, after review: on a Talent page a Brand in `brandsWorkedWith` and in `exclusivities` has `category` (id, nameRo, nameEn); on a Project page each item of `talents` has the `source` and `updatedAt` of the Talent | api, brief |
| 2026-12-12 | Engine order, approved by the team lead after the ranking was measured on the Dataset: Opportunities with the same score are ordered by the sum of the members' Reach, descending (unknown counts as 0), before the id; no score changes | engine, brief |
| 2026-12-12 | Pitch input, approved by the team lead: the model gets a Talent Anchor's fields, each member's three most recent Projects, and the Reasons that apply without points and with names (Genres, Audience Segments, Platforms in common, the Connection Path with names and titles); the output fields stay, `text` now ends with one concrete idea | ai, brief |
| 2026-12-12 | Pitch, after review: the input gives the Platforms of the members and of a Project Anchor and one list of the Platforms the idea may name (none when there is none); a planned Project (status `proposed` or dated after today) is never given as work done; the Platform of `text` and the names in `nextSteps` are checked before a Pitch is returned or kept | ai, brief |
| 2026-12-12 | Pitch, asked by the team lead: the Pitch is a title and a text; `nextSteps` is removed from the output, from the checks and from the card detail | glossary, product, ai, api, card-detail, brief |
| 2026-12-12 | Groups with a Project Anchor, asked by the team lead: `groups` is allowed with a Project Anchor (rule 3); each member is scored against the Project as with `people` and the members against each other as with `groups`; where a Reason has one list or count, it holds what the Project has in common with at least one member; the card has the paths between the members, then each member's path to the Team, and Fits Roles per member; Interpret gives `groups` for several people asked for together for a Project; no result of a Query that was already allowed changes | query-spec, engine, ai, api, card-detail, test-set, brief |
| 2026-12-12 | Groups with a Project Anchor, after review: when the members do not fit the same Roles, the card names who fits and the card detail has one Fits line per member | ask, card-detail, brief |

## Cumulative Dataset and historical searches

Local development and the public demo share Neon. Use the Query contract for factual listings, recursive credit history, Boolean filters, distinct Roles and contextual scoring. Every added record must enable a new answer or improve a ranking or its explanation. Never infer personal familiarity from a lineup. A missing source for a required criterion pauses the search.
