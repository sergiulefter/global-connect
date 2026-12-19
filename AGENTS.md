# AGENTS.md

Rules for any AI coding agent working in this repository. Read fully before
doing anything.

## 1. The project in five lines

Global Connect is a web app for the marketing team of an entertainment group.
A user asks a question or sets filters; both become one Query, which may
start from a Talent, a Project, a Brand, a Genre or an Audience Segment.
A deterministic Engine lists factual evidence or ranks Talents, alone or in groups, into Opportunities.
Apart from approved Dataset imports, data changes only through human-approved Proposals.
The AI does exactly three jobs: Interpret, Extract, Pitch.

## 2. Read before you write

Always read, in this order:
1. `docs/00-product/glossary.md`
2. `docs/00-product/product.md`
3. `docs/01-architecture/overview.md` and `stack.md`
4. The docs for the part you were asked to build (reading map in
   `docs/04-build/plan.md`)
5. `docs/04-build/agent-rules.md` for the working procedure

The docs are the source of truth. If code and docs disagree, the docs win.
If two docs disagree, stop and tell the human. Do not pick one.

## 3. Hard rules

1. Never guess. If something you need is not in the docs, stop and ask the
   human one precise question.
2. Use glossary names exactly, in code identifiers and in comments. Do not
   invent synonyms (no "match", "recommendation", "suggestion", "user
   query", "person" in code: the code name is Talent).
3. Do not add a dependency that is not listed in `stack.md`.
4. Do not create files or folders outside the layout in `stack.md`.
5. Do not edit anything under `docs/`, this file, or `PROJECT-BRIEF.md`
   unless the human explicitly asks. A change of behaviour is made in the
   docs first, then in code.
6. No interface text inside components. Every visible string comes from
   `messages/ro.json` and `messages/en.json`, with identical keys in both.
7. The Engine contains no AI call, no network call, no database call and no
   use of the current time. It receives everything as arguments.
8. The AI never writes to Active Data, never chooses a Talent and never
   changes an Opportunity Score. The model is given no tools to call.
9. All model calls go through the single model client described in
   `docs/01-architecture/ai.md`. No other file contains a model URL or key.
10. Validate with Zod at every boundary: API input, API output from the
    model, seed files.
11. No free-form graph or network drawing and no 3D scene; the one spatial
    view is the Disc (`docs/02-ui/disc.md`), where every position has a
    fixed meaning. Glass, glow, colour and motion only as
    `docs/02-ui/design-system.md` lists them. No sparkle icons, emoji or
    chat bubbles. The answer to a question is cards, not text.
12. Data rules (`docs/03-data/dataset-template.md`): Talents and Projects are
    real and come only from public information; the Dataset has no Brands until real ones are approved; only permitted demo portraits
    in `public/assets/talents/` on the Globe, no other images, voices or music; a value that is not public is empty. An Open Role count is an estimate
    and is labelled so on screen.
13. Never commit `.env.local` or any key.
14. Do not build anything listed under "Out of scope" in `product.md`.
15. Never store a value that can be calculated from Active Data (see
    "Derived, never stored" in `docs/01-architecture/data-model.md`).
16. There are no user roles and no login. "Role" means a position on a
    Project.
17. Never test or benchmark the local AI with a cold system prompt. After
    any change to the prompt, including its lists or date, warm the exact
    new version on the target model and wait for success before testing.
    If unsure whether it is warm, warm it first. Use `npm run ai:check`
    for Interpret. Warm Extract and Pitch separately through the model
    client when testing those jobs. Measure and report only warm requests.
    Read [Mac model operations](docs/05-ops/models.md#managed-mac) before
    changing prompts, lists used in prompts, models, model settings,
    deployment or worker startup. On the managed Mac, follow the
    [prompt checks](docs/05-ops/models.md#prompt-checks-before-benchmarks-and-review)
    for every affected job. Verify both full prompt readiness in RAM
    and the matching prefix on SSD before running live benchmarks.
    No time expiry applies to saved prefixes. Idle workers still exit,
    and a new Bucharest date changes Interpret and Extract. The managed
    Mac can reuse the instructions and lists from SSD. Verify the full
    dated prompt is ready before timing it. The December 16 cold trials
    were one-time exceptions. The private manager runs outside this repo.

## 4. Your knowledge may be older than the installed libraries

Check `package.json` for the installed versions. If an API you remember
fails or is flagged as deprecated, read the documentation of the installed
version before trying again. Do not downgrade a package to make old code work.

## 5. Commands

These scripts are created with the project scaffold and must exist with
these names.

| Command             | Does                                           |
|---------------------|------------------------------------------------|
| `npm run dev`       | Starts the app on http://localhost:3000        |
| `npm run db:up`     | Checks connectivity to Neon                     |
| `npm run db:push`   | Applies the schema                             |
| `npm run db:seed`   | Loads `data/seed/*.json` into empty tables     |
| `npm run db:reset`  | Refuses destructive resets on Neon              |
| `npm run typecheck` | TypeScript, no emit                            |
| `npm run lint`      | ESLint                                         |
| `npm test`          | Vitest                                         |
| `npm run build`     | Production build                               |

Use `npm run db:import` to preview a cumulative seed and `npm run db:import -- --apply` after backing up Neon. Never truncate the shared Store.

## 6. A change is finished only when

1. `npm run typecheck`, `npm run lint` and `npm test` pass.
2. Every "Done means" line of the feature or screen you touched is true.
3. Both languages show text for everything you added.
4. You report: files changed, checks run with results, anything not done.
5. For changes to prompts, their lists, models or model settings on the
   managed Mac, complete rule 17 even if no benchmark was requested.
   Before review or handoff, verify production last and report RAM
   readiness and SSD persistence per job for both the tested revision
   and production. If the Mac is unreachable or verification fails,
   report what remains incomplete and why. Do not mark the work ready.
