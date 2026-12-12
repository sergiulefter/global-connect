# Stack

## Tools

Install the latest stable version of each at the start of the event and
write the installed version in the last column. The lockfile is the pin.

| Purpose        | Tool                                   | Installed version |
|----------------|----------------------------------------|-------------------|
| Runtime        | Node.js (current LTS)                  | 24.14.1 |
| Package manager| npm                                    | 11.11.0 |
| Framework      | Next.js, App Router, `src/` directory  | 16.5.1 (React 19.3.1) |
| Language       | TypeScript, `strict: true`             | 6.0.3 |
| Styling        | Tailwind CSS                           | 4.3.5 |
| Database       | PostgreSQL, run with Docker Compose    | 19.0 (image `postgres:19`) |
| Data access    | Drizzle ORM and drizzle-kit            | drizzle-orm 0.45.4, drizzle-kit 0.31.11 |
| Database driver| `pg` (node-postgres), `@types/pg`      | 8.23.1, 8.23.1 |
| Validation     | Zod                                    | 4.6.7 |
| Tests          | Vitest                                 | 5.1.2 |
| Icons          | lucide-react                           | 1.91.0 |
| Fonts          | `next/font/local`, one font downloaded during the event (`design-system.md`, "Type") | |
| Animation      | `motion` (import from `motion/react`)  | 15.0.2 |
| Background     | `@paper-design/shaders-react` (`MeshGradient` only) | 0.0.84 |
| Lint           | ESLint, `eslint-config-next`           | 10.17.0, 16.5.1 |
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
