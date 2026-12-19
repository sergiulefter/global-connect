# Stack

## Tools

Install the latest stable version of each at the start of the event and
write the installed version in the last column. The lockfile is the pin.

| Purpose        | Tool                                   | Installed version |
|----------------|----------------------------------------|-------------------|
| Runtime        | Node.js (current LTS)                  | 24.14.1 |
| Public demo    | Cloudflare Workers, `@opennextjs/cloudflare`, `wrangler` | OpenNext 1.21.0, Wrangler 4.173.1 |
| Package manager| npm                                    | 11.11.0 |
| Framework      | Next.js, App Router, `src/` directory  | 16.5.1 (React 19.3.1) |
| Language       | TypeScript, `strict: true`             | 6.0.3 |
| Styling        | Tailwind CSS                           | 4.3.5 |
| Database       | PostgreSQL on Neon | 17 |
| Data access    | Drizzle ORM and drizzle-kit            | drizzle-orm 0.45.4, drizzle-kit 0.31.11 |
| Database driver| `pg` (node-postgres), `@types/pg`      | 8.23.1, 8.23.1 |
| Validation     | Zod                                    | 4.6.7 |
| Tests          | Vitest                                 | 5.1.2 |
| Icons          | lucide-react                           | 1.91.0 |
| Fonts          | `next/font/local`, one font downloaded during the event (`design-system.md`, "Type") | |
| Animation      | `motion` (import from `motion/react`)  | 15.0.2 |
| Background     | `@paper-design/shaders-react` (`MeshGradient` only) | 0.0.84 |
| Lint           | ESLint, `eslint-config-next`           | 10.17.0, 16.5.1 |
| Portrait generation | `sharp` (build only) | 0.35.6 |
| Build tooling  | `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@tailwindcss/postcss` (Tailwind 4), `tsx` (runs the seed and reset scripts) | typescript 6.0.3, @types/node 24.19.5, @types/react 19.3.3, @types/react-dom 19.3.0, @tailwindcss/postcss 4.3.5, tsx 4.23.15 |

Nothing else is installed without the team lead's agreement. In particular:
no component library, no state library, no i18n library, no AI SDK, no
chart or graph library, no 3D library, no animation library other than
`motion`.

## Fixed choices

- Pages are client components. They load data from the API with `fetch`.
- All server logic is in route handlers under `src/app/api/`.
- The model is called with plain `fetch` (see `ai.md`).
- Language, AI Switch, the current Query and the last three questions are
  kept in `localStorage` and in one React context.
- Translation is a small own module (see `02-ui/i18n.md`).
- `next.config.ts` sets `agentRules: false` and
  `experimental: { agentUpgrade: false }`. Without them `next dev` writes its
  own blocks into `AGENTS.md`, which only the human edits.

## Folder layout

    AGENTS.md
    CLAUDE.md                  one line, @AGENTS.md: Claude Code loads AGENTS.md
    .claude/                   settings.json: Claude Code settings shared by the team
    docs/
    data/seed/                 the Dataset as JSON files
    public/assets/talents/     demo portraits keyed by Talent id and sources.json
    messages/ro.json
    messages/en.json
    portraits.mjs              generate cropped WebP assets and their manifest
    public/_headers            Cloudflare browser caching for versioned assets
    public/assets/talents/thumbs/   generated WebP crops, ignored
    src/components/portrait-assets.json   generated filename hashes, ignored
    dev-cloud.mjs              run local Next.js against the public Store
    open-next.config.ts        Next.js adapter for the public demo
    wrangler.jsonc             Worker, assets and custom domain
    .open-next/                generated Worker build, ignored
    .wrangler/                 local Cloudflare state, ignored
    .env.cloud.local           optional hosted runtime DATABASE_URL, ignored
    .env.example               every variable from ai.md, without secrets
    src/
      app/
        layout.tsx
        fonts/                  the font files (design-system.md)
        page.tsx                Landing page   route /
        landing-snapshot.json   Static example for the landing page
        app/page.tsx            Ask screen     route /app
        app/layout.tsx          Local model lease for Ask and Edit
        app/edit/page.tsx       Edit screen    route /app/edit
        talents/[id]/page.tsx   Talent page    route /talents/{id}
        projects/[id]/page.tsx  Project page   route /projects/{id}
        brands/[id]/page.tsx    Brand page     route /brands/{id}
        api/                   one folder per endpoint in api.md
      components/              one file per component in design-system.md
      engine/                  pure functions only, with *.test.ts beside
      server/
        db/                    schema, client, seed, cumulative import, connectivity check
        proposals/             create, apply, decide
        ai/                    model client, prompts, the three jobs
      shared/                  Zod schemas and types used by both sides
      i18n/                    the translation module

Configuration files that a Next.js project needs are allowed at the root
even though the layout below does not list them: `package.json`,
`package-lock.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`,
`eslint.config.mjs`, `vitest.config.ts`, `drizzle.config.ts`, `.gitignore`, and
`src/app/globals.css`. An empty folder of the layout keeps a `.gitkeep`.

## Navigation

The public landing page at `/` uses a static illustrative example. Refresh its catalogue metadata on a Dataset import while keeping its authored scores and Pitch separate from Engine output. All its links into
the app open Ask at `/app`. The app header links Ask and Edit at
`/app` and `/app/edit`. API routes stay under `/api`.

Redirect old links from `/landing` to `/` and from `/edit` to `/app/edit`.
When both `anchorType` and `anchorId` are present at `/`, redirect to
`/app` with the query parameters so shared searches still work.

### Landing story

Keep fictional Brand names and their campaigns off the landing Globe.
The NIBIRU story follows Andra and Smiley through their duet “Doar vina ta”.
The landing snapshot omits the previous example’s three Talents and
Projects named for them. The app keeps the full Dataset.
The opening screen shows the percentage of pairs of the group's own
Talents with no shared Project on record. Count each unordered pair
once, exclude External Talents and round to the nearest whole percent.
Calculate this from the landing snapshot when it loads. Sharing a lineup
counts as a shared Project here. It does not imply a direct collaboration.

Preview three questions in the Composer. Type each question in turn.
With reduced motion, show the first in full and keep it still. The next
screen pairs all three questions with their answer types and a short
example of what the visitor can learn. These previews make no requests.

One gesture advances one screen. Keep the five numbered steps of the
NIBIRU example together, followed by the closing invitation and data note.
Replay the Card detail Pitch on the fourth step. Keep its AI badge visible
while the skeleton and progress line give way to the complete example and
its revision controls. The controls are illustrative and inert. Use the
authored Pitch in both languages and make no model or API request.
Show the finished Pitch immediately on return or with reduced motion.
Explain that the scores and
idea were written for the page and distinguish public facts, fictional
Brands and demonstration values. Keep the story copy in both message files.

## Static assets and freshness

Run `npm run portraits` to regenerate the two WebP sizes from the local
originals and the focus coordinates in `sources.json`. Development and
production builds do this automatically. Keep Sharp outside the Worker.
Use content hashes in the filenames and ship the manifest with the client.
Only versioned Next.js static files and generated portraits receive one year
of immutable browser caching. Keep HTML, original portraits and the API
outside those rules. Each new metadata request reads
the current Data Version and pending count. A deployment never reseeds the
Store.

## Neon

Use the pooled Neon runtime URL for both development and deployment.
`db:up` checks the connection. `db:reset` refuses to truncate the shared Store.
Only provision an empty database with `db:push` and `db:seed`. For an approved
cumulative Dataset, validate all seed files and preview `db:import`. Back up
the entire Store including Proposals before using `db:import -- --apply`.
Lock meta as for approval. Validate existing rows and the merged graph,
insert only the additions, and increment the Data Version once if changed.
Compare the previous approved Dataset, incoming Dataset and Store when a
baseline is supplied. Preserve local changes and withdrawals. Flag incoming
corrections, possible withdrawals and conflicts for separate review.
Never restore a removed record or infer a deletion from a missing row.
A Dataset that removes or corrects records goes into a new empty Store with
`db:push` and `db:seed`. The team lead or the owner switches `DATABASE_URL`
and keeps the previous Store as the backup. Proposals stay in the old one.
A conflict rolls back the transaction. Test fixtures can live alongside
Engine tests. Never ship model evaluation answers in runtime code.

## Public deployment

The Worker `globalconnect` serves `globalconnect.sergiulefter.com` over
HTTPS. Build with Node 24, `npm ci` and `npm run build:cloudflare`.
Deploy with `npm run deploy:cloudflare`. In Workers Builds, connect
`sergiulefter/global-connect` at the repository root, set `NODE_VERSION=24.18.0`
and use `main` as production branch with previews disabled. Use
`npm run build:cloudflare` and `npm run deploy:cloudflare` as the build and
deploy commands. Leave the path filters empty so every push to `main`,
including a merged pull request, builds the app.

OpenNext generates a module containing local dotenv values. The build
replaces it with empty defaults before Wrangler bundles the Worker.
Set `DATABASE_URL` (the Neon pooled URL) and the configured Model Provider
settings from `ai.md` as Worker secrets. Use a PostgreSQL login with
read and write access to the demo tables and no schema or TRUNCATE rights.

Use a dedicated hosted PostgreSQL database. Apply `npm run db:push` and
`npm run db:seed` once against the empty database using its administrator
`DATABASE_URL`. Deployments never reset, seed or change the schema.
Use request-local connections in the Worker. Keep the shared pool for
local Next.js. The Worker reads runtime settings from Cloudflare. Keep
secrets out of the build environment and the repository.

The opt-in `npm run ai:check` command uses the same server modules and
requires no running Interface. See `05-ops/models.md` for the demo check.
The optional Mac model manager is maintained separately from the web app.
It runs under launchd and uses the existing model environments. Follow
[Managed Mac](../05-ops/models.md#managed-mac) to enable and verify
preparation on the deployed Worker.

## Environment variables

Use the runtime Neon DATABASE_URL in .env.local or .env.cloud.local for dev:cloud.
Keep administrator credentials separate. Approvals affect the public demo.
For Model Provider settings see ai.md.

## Done means

- A new machine goes from clone to running app with: `npm install`,
  `npm run db:up`, `npm run dev`.
- Every script named in `AGENTS.md` section 5 exists and works.
- The version column above is filled in.
