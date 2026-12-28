<h1 align="center">Global Connect</h1>

<p align="center">
  <strong>Find the right collaborators for a show, festival or campaign.</strong><br>
  Explore the credits behind each connection and see why a shortlist fits your brief.
</p>

<p align="center">
  <a href="https://globalconnect.sergiulefter.com/app"><strong>Open the app</strong></a> ·
  <a href="https://globalconnect.sergiulefter.com/">Take the tour</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="docs/README.md">Technical docs</a>
</p>

<p align="center">
  Built for the <strong>HACKSTAGE 2026</strong> hackathon.<br>
  The <a href="https://github.com/sergiulefter/global-connect/tree/hackathon-submission"><code>hackathon-submission</code></a> branch is frozen at
  <a href="https://github.com/sergiulefter/global-connect/commit/b447f5079754e57ba5e133f8b29776002196b9ae"><code>b447f50</code></a>,
  the last commit on <code>main</code> before the submission deadline on 13 December 2026.<br>
  Development continues on <code>main</code>.
</p>

## Who should we bring to NIBIRU next summer?

Global Connect helps entertainment marketing teams turn a brief into a shortlist. Ask the question in Romanian or English and AI translates it into editable filters. You can also [open NIBIRU on the Globe](https://globalconnect.sergiulefter.com/app?anchorType=project&anchorId=prj_nibiru) and set the filters yourself.

Change the audience, dates or Roles and the same deterministic Engine recalculates the ranking. Open an Opportunity Card to see where each point came from, which Risks need attention and what information is missing. The **0–100 Opportunity Score** measures fit with the brief.

### Follow the credits

Who could introduce the NIBIRU team to Andra? The [guided tour](https://globalconnect.sergiulefter.com/) follows her duet with Smiley.

```mermaid
flowchart LR
    A["Andra"] ---|"Doar vina ta · 2022"| B["Smiley"]
    B ---|"9 programme listings · 2026"| C["NIBIRU"]
```

The [credits](data/seed/projectTalents.json) link Andra and Smiley through the [music video](https://www.youtube.com/watch?v=h8YH3T7MYz4). A shared festival lineup counts as appearance history, but by itself it cannot establish a direct collaboration. Across NIBIRU's 79 programmes, that rule keeps [95 pairs](src/engine/catalogue.test.ts) from being counted as direct collaborators.

The tour uses [illustrative scores](src/app/landing-snapshot.json) and a [sample Pitch labelled as AI-generated](messages/en.json). The [live app](https://globalconnect.sergiulefter.com/app) calculates results from the current approved data.

## Explore the catalogue

| Start with a question | What you can inspect |
| --- | --- |
| Who appeared in at least three NIBIRU programmes? | Dated credits for each Talent who met the condition. [Try the API example](#query-the-api). |
| Who could help INNA reach a new audience? | Ranked Talents, the audience each could add and their Connection Paths. |
| Who could host a live show with a comedian? | Groups of two or three, with a Role for each member when the brief specifies them. |
| Where could a particular Talent appear next? | Open Projects or a new Project Idea with a proposed format and collaborators. |

On **Ask**, rotate the Globe and zoom through the catalogue before running a search. A Talent, Project, Brand, Genre or Audience Segment can serve as the starting point, called the Anchor.

On **Edit**, submit a change as a Proposal. A reviewer can edit it before approving or rejecting it. Approval updates Active Data and increments the Data Version in one transaction. The decision stays in History.

> [!IMPORTANT]
> Anyone with access to the demo can submit and decide Proposals. Use demo data only. The [bundled Dataset](docs/03-data/dataset-template.md) includes 118 Talents, 354 Projects and 874 participation credits. The current Dataset removes fictional Brands, fees and budgets.

## How a search works

1. **Build the Query.** Interpret turns a question into editable filters. Manual Mode lets you set the same filters with the AI Switch off.
2. **Check the evidence.** The API validates the Query with Zod, checks its IDs against Active Data and supplies the date in Europe/Bucharest. Factual searches return supporting records without ranking.
3. **Rank Opportunities.** For a shortlist, the Engine applies eligibility rules, scores eligible candidates and returns up to ten Opportunities with Reasons, Risks and Unknowns. For example, a series that disallows Returning Guests excludes guests from previous episodes.

**Reading a score.** The [baseline](src/engine/values.ts) assigns up to 25 points for audience fit, 20 for connections, 15 each for Skills and Roles, 10 for Genre and 5 each for experience, platform and internal status. The [Music, Entertainment and Marketing profiles](src/engine/profiles.ts) change the weights according to the Project type or your override. A component that cannot be applied contributes half its weight, rounded half up. That can give two people similar scores even when little is known about either. Reach breaks ties for people and groups, followed by ID. Project ties use the Project ID.

**Reading the evidence.** Discovery favours a shared collaborator. Proven chemistry favours direct work. Balanced values the two equally. A shared lineup alone establishes neither. The catalogue is partial, so an absence means no qualifying credit was found in the selected scope. Unsupported requirements pause the search. Factual answers show the supporting records without a score or Pitch.

The [Engine](src/engine/engine.ts) is a pure TypeScript function. The same Query, Active Data and date produce the same result. It has no database, network, clock or model access.

| AI job | Endpoint | Output |
| --- | --- | --- |
| Interpret | `POST /api/ai/interpret` | A Query and any warnings for review |
| Extract | `POST /api/ai/extract` | Pending Proposals from an update written in plain language |
| Pitch | `POST /api/ai/pitch` | A title and short pitch for an Opportunity the user selected |

All three jobs use one [model client](src/server/ai/modelClient.ts). The Engine controls ranking. Only approved Proposals and authorised Dataset imports change Active Data.

## Run locally

Use **Node.js 24** and **npm 11**. The [stack guide](docs/01-architecture/stack.md) records the tool versions, and the [lockfile](package-lock.json) pins dependencies.

```sh
git clone https://github.com/sergiulefter/global-connect.git
cd global-connect
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) for the self-contained tour. It runs without a database or model. The development and build scripts generate the Globe's WebP portraits automatically.

### Connect Ask and Edit

Stop the development server. On a fresh checkout, copy [`.env.example`](.env.example) to `.env.local` and set `DATABASE_URL` to the pooled runtime connection for the team's existing Neon Store. Leave `DATABASE_OWNER_URL` unset for everyday development. Keep credentials out of Git. The team shares one populated database, so skip provisioning, schema pushes and seeding. Approval in Edit changes the shared data.

```sh
npm run db:up
npm run dev
```

`db:up` checks connectivity. Open [Ask](http://localhost:3000/app) or [Edit](http://localhost:3000/app/edit). Turn the AI Switch off to search, use the edit form and review Proposals without a Model Provider.

<details>
<summary><strong>Enable Interpret, Extract and Pitch</strong></summary>

Configure OpenAI-compatible providers in `.env.local`. Base URLs end in `/v1`.
For the managed Mac, use the team’s local endpoints and API key, set `LOCAL_MODEL_MANAGER=true` and keep `INTERPRET_RESPONSE_CACHE=false` for fresh evaluations. The app starts on **Local**. `MODEL_PROVIDER` selects the provider for direct command-line model runs.

| Provider | Settings |
| --- | --- |
| `local` | Set `LOCAL_BASE_URL`, `LOCAL_MODEL` and `LOCAL_API_KEY`. Use `LOCAL_FAST_BASE_URL` and `LOCAL_FAST_MODEL` for a separate Pitch and Extract model, or leave both empty to reuse the Interpret model. |
| `hosted` | Set `HOSTED_BASE_URL`, `HOSTED_MODEL` and `HOSTED_API_KEY` for all three jobs. Set a separate, strong `HOSTED_ACCESS_PASSWORD` to enable the **LLM** switch. |

Select **LLM** in Ask or Edit and enter the shared access password. The browser keeps a signed session cookie for up to eight hours. Selecting **Local** clears it. Leaving the password blank disables hosted access. For the public demo, set the password as a Cloudflare Worker secret.

The default timeout is `AI_TIMEOUT_MS=20000`. Reuse of completed Interpret responses is opt-in with `INTERPRET_RESPONSE_CACHE=true`. Restart after changing settings. See the [model setup and warm-up checks](docs/05-ops/models.md) before running live evaluations.

</details>

### Query the API

*“Cine a apărut în cel puțin 3 programe NIBIRU?”* asks who appeared in at least three NIBIRU programmes. Send the structured Query directly to the running app to reproduce the search without a model.

```sh
curl -sS http://localhost:3000/api/opportunities \
  -H 'Content-Type: application/json' \
  -d '{
    "query": {
      "intent": "facts",
      "condition": {
        "history": { "projectId": "prj_nibiru", "scope": "descendants", "min": 3 }
      }
    }
  }'
```

With the bundled seed and a run date of 13 December 2026, `facts` contains **25 Talents** and their supporting credits. The `opportunities` array is empty because this is a factual search. See the [Query rules](docs/01-architecture/query-spec.md) and [API reference](docs/01-architecture/api.md) for ranked searches.

## Verify and deploy

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Generate Next.js route types and run TypeScript in strict mode |
| `npm run lint` | Check the code with ESLint |
| `npm test` | Run the Vitest suite, including [90 catalogue cases](src/engine/catalogue.cases.json) |
| `npm run build` | Build the production Next.js app |
| `npm run ai:check` | Check the configured models and exercise Interpret against the current Store |
| `npm run test:catalogue` | Test structured Queries against a running app. See [evaluation options](docs/05-ops/models.md#repeatable-catalogue-evaluations) for live, bilingual and multi-turn checks |

### Full regression on one revision

From a clean checkout with Git history and the runtime Neon connection, run `npm run test:regression -- --report=/tmp/gc-structured.jsonl`. Choose a new private report path outside the repository each time. The runner reads the Store, verifies it against the seed, invokes the application functions directly and checks the commit, date and Data Version throughout. The final line must say `complete: true`. Inspect failures separately.

By default, the runner uses reference Queries without inference. It checks catalogue controls, applicable scenarios, L6 and the diagnostic briefs. Historical outputs from [the handoff](https://github.com/sergiulefter/global-connect/tree/2f471728cd2e57a74c7e7d524c38d20be3c252da/pregatire/explorare/tools) are replayed separately. The 158 and 202 entries overlap on six exact questions, giving 354 distinct prompts. All 360 entries retain their original file and position.

For a separate live report, first [prepare and verify Interpret and Pitch in RAM and on SSD](docs/05-ops/models.md#prompt-checks-before-benchmarks-and-review) for this exact revision, run the warm local `npm run ai:check`, then add `--live` with a different report path. This mode requires managed Local models. It runs up to four independent cases at once, keeps each conversation in order and runs Pitch cases separately. The report follows the original case order. It bypasses completed Interpret answers and clears the process-local Pitch cache before each call. It includes all three catalogue and scenario variants, all L6 cases, diagnostic briefs, conversation probes, two six-edit Pitch chains, nine demo conversations and the handoff prompts. The new holdout families remain separate.

Read the private traces for lost constraints, unnecessary refusals, evidence, and creative quality. Demo and archive outputs need human review and stay outside the pass rate. Historical model output can itself be wrong. Leave the production prompts warm and verify them last. Never commit a report.

### Offline scale checks

Run `PROFILE_TRIOS=1 npm test -- src/server/ai/scaleProfile.test.ts` on a quiet machine. The opt-in profile compares unrestricted trios for 1,000 synthetic candidates with an independent traversal of all 166,167,000 triples. It checks the top ten, ties, full cards and an experimental upper bound that leaves equal scores in contention. The Engine still uses its existing ranking path. Compare the two scan times separately from shared setup and end-to-end Engine time.

The same command measures individual and pair ranking, the number of profiles with no history, and the change in Interpret prompt size in UTF-8 bytes. The identity checks exercise the name resolver and simulate model output for an alias collision. They make no model calls and do not write to the Store.

### Independent question families

`npm run test:catalogue -- --suite=briefs` checks the structured references from the [100 new scenarios](src/server/ai/evaluationBriefs.ts). The default diagnostic set covers 70 questions. Keep the 30 questions in `--set=control` for independent verification after tuning. Each family belongs to one set. The suite uses each question's original language. Use `--cases=1,8` to select permanent IDs within a set.

Structured runs skip the 15 expected refusals across both sets. After the [local model checks](docs/05-ops/models.md#prompt-checks-before-benchmarks-and-review), add `--live` for Interpret, follow-ups and creative Pitches. Save a private report with `--report=/tmp/briefs.json`. Check the generated text against the brief by hand. Filter equivalence and refusal counts are diagnostics. They cannot turn a failed Query or evidence check into a pass.

### L6 evaluation

Run `npm run test:catalogue -- --suite=l6` against the app on the L6 catalogue. It checks 12 rankings and two episode searches without inference. For shared episodes, case 13 includes the host and all other credited participants unless the question explicitly asks for guests. The December 17, 2026 rankings are fixed in the [handoff cases](src/engine/l6.cases.json). On other dates the runner recomputes them from the seed using the reference Queries.

After [verifying the warm local models](docs/05-ops/models.md#prompt-checks-before-benchmarks-and-review), add `--live --report=/tmp/l6.json` for all 16 Romanian questions. Each starts a new conversation. The last two cases require a safe pause because the available credits cannot establish the answer. Use `--set=diagnostic` for development. Reserve `--set=control` for independent verification. Case numbers stay fixed when filtering. L6 runs separately from `--suite=all`.

Check Query equality, Talent IDs, order, scores and credit evidence separately. The runner checks the context for every ranked card and requests a Pitch for the actual first result. Read the generated ideas in the private report for unsupported claims, respect for the brief and creative usefulness. Automated checks cannot assess those qualities. A failed check gives a nonzero exit status.

#### L6 import findings and follow-up

On 17 December 2026, the Data Version 7 import (`b1f8b93`) passed all 100 structured [catalogue cases](src/engine/catalogue.cases.json). The local model returned the expected people in all 100 searches, but only 17 Queries matched the reference exactly and 18 matched the history checks. Different filter representations can return the same people today and diverge as the catalogue grows. Keep checking both the people and their supporting credits.

| Search | Original finding | Follow-up, including later fixes |
| --- | --- | --- |
| Fain & Simplu, episode 292 | Interpret required the parent series and returned HTTP 502 twice. The Engine could answer the episode Query directly. | Fixed. The guest search returns Alex Velea, Connect-R and Smiley. A shared-episode search without a role restriction also includes the host. |
| Catalogue 95 · campaign and beauty experience | The same two Skills appeared in a different order. | Compare Skill IDs independent of order. Require the complete supporting evidence on each Talent as well as the expected names. |
| Catalogue 96 · TikTok and adventure reality | An extra video series filter introduced unrelated credits. | Fixed in the live retest. The two requested criteria were combined with AND, so the Query still differed from the reference. |
| Catalogue 97 · TikTok and film appearances | Interpret used film credits where the reference used the film cast Skill. | Resolved in [PR 77](https://github.com/sergiulefter/global-connect/pull/77). Film appearances require a lead, featured or guest credit on a realized film. Crew-only credits and proposed work do not qualify. An explicit Skill question still uses the Skill. Both interpretations identified 36 cast members before the other filters on the original snapshot. |
| Catalogue 98 · at least three music credits | The Query omitted the finished status, which could count active work. | Fixed. The live retest matched the reference Query, including the minimum and finished status. |

The later live retest covered catalogue cases 86–88 and 96–98. All six returned the expected people and four matched the reference Query exactly. Retain the historical 100-case baseline. The current suite has 90 active cases with original IDs 1–75 and 86–100. The separate 16-case L6 suite uses its own numbering.

#### L6 high-priority regression checks

The original 16-case evaluation at `02805b9` passed 6 strict checks. All 12 rankings had the right people and scores, even when the filters could have admitted an ineligible performer. Keep these checks separate from the catalogue cases above.

| L6 cases | Required behavior |
| --- | --- |
| 1, 3, 5, 7, 9, 11 | A joint performance needs lead or featured credits for both people on the same finished song or music video. An unrelated TV appearance or a producer credit alone cannot qualify the pair. Keep the qualifying recording available to Pitch. |
| 15 | A compilation or mutual contact cannot establish that two people faced each other. Pause with `pair_history`. |
| 16 | Song production and video direction cannot establish video production. Pause with `missing_credits` when the requested credit is unavailable. |

For case 14, try both podcast titles, both hosts or a title and a host. Each show must contribute its own credited episode. A guest question restricts both credits to guests. An appearance question allows any credited role.

For cases 5 and 6, inspect the shared credits on the Smiley and Connect-R cards. Both should include the joint recording. In the broader search, keep the most recent direct work alongside a finished recording when both are available. The runner checks the credit context of every ranked card, including those below first place.

The two pause checks require the correct reason and the original question marked unverified. A generic refusal or an empty result fails. The application still supports a request for the video director and the song producer when both are credited.

**Pitch quality checks.** Compare each pair of adjacent ranking cases. A shared performance and broader work history should inspire different actions, even when both searches put the same Talent first. For an open brief the app combines a fictional setting and a story element. These suggestions never enter the catalogue or ranking. An explicit format or creative constraint takes precedence.

Try “Altă idee” and “Another idea” on a card, then request just a platform change. A new idea should change the premise and title while keeping the participants and constraints. A platform edit may keep the premise. The app retries a reused title, substantial text overlap, some language errors and unsupported popularity claims once. Read the resulting text for natural phrasing, implied claims and repeated concepts that use different words.

### Maintain the Store

**The corrected v2 Dataset is live.** On 21 December 2026 the owner approved an in-place update of the existing Neon Store to Data Version 9. The update preserved the Proposals and removed retired demonstration records. Keep the existing connection. No provisioning or reseeding is needed. Use `npm run db:verify-seed` for a read-only comparison of all Active Data with the bundled Dataset. Later approved edits can legitimately produce differences.

Run `npm run db:import` to preview a cumulative Dataset. Use `npm run --silent db:import -- --json` for the complete comparison including every changed top ten. The report checks all factual controls and Talent rankings, shared vocal credits supplied to Pitch, similar names and titles, reused sources, missing credits, credit and Skill discrepancies, historical Roles absent from casting profiles and Reach source issues. Review the advisory `consistency` flags manually. The separate `review` field covers reconciliation. Before applying an approved import, back up the entire Store, including Proposals. Then run `npm run db:import -- --apply`. Conflicts roll back the transaction. Never truncate the shared Store. `npm run db:reset` refuses destructive resets on Neon.

For a three-way import preview, pass the previous approved seed directory
with `npm run db:import -- --baseline=/path/to/previous/seed --json`.
The report identifies changed fields by record key. Local edits and
removals are preserved. Incoming corrections, possible withdrawals and
conflicts block publication pending review. Resolve them through approved
Proposals or a separately reviewed migration. The importer remains
additive and cannot override approved Proposals with a baseline flag.

In Edit, a standalone statement such as “INNA is available on 2027-02-15”
proposes releasing only the requested date. Check the original period
and release dates before approving. Both remaining periods are written
in the same transaction. An ambiguous date cannot release a whole period.

### Deploy to Cloudflare Workers

Production builds from `main` with OpenNext. Use `npm run build:cloudflare` to build and `npm run deploy:cloudflare` to publish with Wrangler. Configure the database and model credentials as Worker secrets. Deployments leave the schema and data intact. See the [deployment guide](docs/01-architecture/stack.md#public-deployment) for runtime privileges and build settings.

## Find your way around the repository

| Area | Implementation | Guide |
| --- | --- | --- |
| Next.js 16 App Router and React 19 | [Pages](src/app) · [API routes](src/app/api) | [Architecture](docs/01-architecture/overview.md) |
| Tailwind CSS 4, Motion and Canvas 2D | [Components](src/components) · [Globe](src/components/Globe.tsx) | [Design system](docs/02-ui/design-system.md) · [Globe](docs/02-ui/disc.md) |
| Romanian and English | [Messages](messages) · [Translation helpers](src/i18n) | [Internationalisation](docs/02-ui/i18n.md) |
| Query validation and scoring | [Shared schemas](src/shared) · [Engine](src/engine) | [Scoring rules](docs/01-architecture/engine.md) |
| PostgreSQL and Drizzle ORM | [Store](src/server/db) · [Proposals](src/server/proposals) · [Seed](data/seed) | [Data model](docs/01-architecture/data-model.md) |
| Model integration | [AI jobs](src/server/ai) | [AI contracts](docs/01-architecture/ai.md) |

Start with the [glossary](docs/00-product/glossary.md) for terminology or the [documentation index](docs/README.md) for the full reading order and dependency map.
