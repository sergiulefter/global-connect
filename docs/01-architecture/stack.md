# Stack

## Tools

Install the latest stable version of each at the start of the event and
write the installed version in the last column. The lockfile is the pin.

| Purpose        | Tool                                   | Installed version |
|----------------|----------------------------------------|-------------------|
| Runtime        | Node.js (current LTS)                  |                   |
| Package manager| npm                                    |                   |
| Framework      | Next.js, App Router, `src/` directory  |                   |
| Language       | TypeScript, `strict: true`             |                   |
| Styling        | Tailwind CSS                           |                   |
| Database       | PostgreSQL, run with Docker Compose    |                   |
| Data access    | Drizzle ORM and drizzle-kit            |                   |
| Database driver| `pg` (node-postgres), `@types/pg`      |                   |
| Validation     | Zod                                    |                   |
| Tests          | Vitest                                 |                   |
| Icons          | lucide-react                           |                   |
| Fonts          | `next/font/local`, one font downloaded during the event (`design-system.md`, "Type") | |
| Animation      | `motion` (import from `motion/react`)  |                   |
| Background     | `@paper-design/shaders-react` (`MeshGradient` only) |      |
| Lint           | ESLint, `eslint-config-next`           |                   |
| Build tooling  | `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@tailwindcss/postcss` (Tailwind 4), `tsx` (runs the seed and reset scripts) | |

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
    messages/ro.json
    messages/en.json
    docker-compose.yml
    .env.example               every variable from ai.md, without secrets
    src/
      app/
        layout.tsx
        fonts/                  the font files (design-system.md)
        page.tsx                Ask screen     route /
        edit/page.tsx           Edit screen    route /edit
        talents/[id]/page.tsx   Talent page    route /talents/{id}
        projects/[id]/page.tsx  Project page   route /projects/{id}
        brands/[id]/page.tsx    Brand page     route /brands/{id}
        api/                   one folder per endpoint in api.md
      components/              one file per component in design-system.md
      engine/                  pure functions only, with *.test.ts beside
      server/
        db/                    schema, client, seed, reset
        proposals/             create, apply, decide
        ai/                    model client, prompts, the three jobs
      shared/                  Zod schemas and types used by both sides
      i18n/                    the translation module

Configuration files that a Next.js project needs are allowed at the root
even though the layout below does not list them: `package.json`,
`package-lock.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`,
`eslint.config.mjs`, `vitest.config.ts`, `drizzle.config.ts`, `.gitignore`, and
`src/app/globals.css`. An empty folder of the layout keeps a `.gitkeep`.

## Database in Docker

`docker-compose.yml` runs one PostgreSQL service:
- image `postgres:<major>`, with the major version fixed in the file (the
  latest stable one at the start of the event), never `latest`;
- user, password and database `globalconnect` (development only);
- port 5432, a named volume, and a health check;
- `npm run db:up` runs `docker compose up -d --wait`.

## Environment variables

Listed in `ai.md`, plus `DATABASE_URL`
(`postgres://globalconnect:globalconnect@localhost:5432/globalconnect`).
They live in `.env.local`; `.env.example` lists them all without secrets.

## Done means

- A new machine goes from clone to running app with: `npm install`,
  `npm run db:up`, `npm run db:push`, `npm run db:seed`, `npm run dev`.
- Every script named in `AGENTS.md` section 5 exists and works.
- The version column above is filled in.
