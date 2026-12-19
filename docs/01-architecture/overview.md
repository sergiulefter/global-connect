# Architecture overview

## Parts

| Part         | What it is                                   | Spec |
|--------------|----------------------------------------------|------|
| Interface    | Pages in the browser. Only talks to the API. | `02-ui/` |
| API          | Route handlers in the same Next.js app.      | `api.md` |
| Engine       | Pure functions. Query + data + date in, Opportunities out. | `engine.md` |
| Store        | PostgreSQL. Holds Active Data and Proposals. | `data-model.md` |
| Model client | One module that calls the Model Provider.    | `ai.md` |
| Model Provider | A model server outside the app (`local` or `hosted`). | `05-ops/models.md` |

For local development the app runs on a laptop using Neon.
The public demo at `globalconnect.sergiulefter.com` runs the same Next.js
pages and API on Cloudflare Workers with the same Neon Store.
Both environments call the Model Provider on another machine. Anyone who
can open the public demo can submit and decide Proposals. Use demo data only.

## Who may call whom

    Interface  ->  API
    API        ->  Engine, Store, Model client
    Model client -> Model Provider
    Engine     ->  nothing

Nothing else. The Interface never calls the Model Provider or the Store.

On Ask and Edit the Interface can renew a Local model lease through the
API. Ask prepares Interpret and Pitch, Edit prepares Extract. Each lease
keeps the needed worker in memory. All tabs share the same workers. The
landing page, Manual Mode and hosted sessions do not request preparation.
Preparation is independent of searches, never creates Proposals and
never blocks the Interface.

## Flow 1: question (AI Switch on)

1. Interface sends the text to `POST /api/ai/interpret`.
2. API builds the prompt and shares a call in progress with the same
   inputs. It reuses a completed Interpret answer only when
   `INTERPRET_RESPONSE_CACHE=true` (`ai.md`, Job 1). Otherwise
   the Model client calls the Model Provider and validates the JSON.
   The API returns a Query, warnings, `notApplied` and `nearest`.
3. Interface puts the Query into the filters (Filter Chips).
4. Continue with Flow 2. The answer on screen is cards, never model text.

## Flow 2: any Query (also Manual Mode)

1. Interface sends the Query to `POST /api/opportunities`.
2. API reads Active Data from the Store, calls the Engine with the Query,
   the data and today's date. Every API route that needs today's date
   reads it once per request through the same function. The calendar day
   follows `Europe/Bucharest`, including daylight saving time, on both
   local servers and Cloudflare.
3. API returns ranked Opportunities or factual Talent evidence, the `hidden` counts and the Data
   Version.

## Flow 3: change the data (Edit screen)

1. AI Switch on: Interface sends the Edit Box text to
   `POST /api/ai/extract`; API validates the model output and stores
   Proposals as pending.
   AI Switch off: Interface sends a form to `POST /api/proposals`.
2. A person decides with `POST /api/proposals/{id}/decision`.
3. On approval the API, in one transaction, applies the change to Active
   Data, marks the Proposal approved and adds 1 to the Data Version.
4. Interface runs Flow 2 again with the current Query.

## Flow 4: pages

The Interface loads a Talent, Project or Brand page with one `GET`. The API
calculates the derived lists (collaborators, shared audience, history) from
Active Data at that moment. Nothing derived is stored.

## Flow 5: Pitch

1. When a card detail opens with the AI Switch on, Interface sends the
   Opportunity to `POST /api/ai/pitch`.
2. API returns a cached Pitch or asks the model, validates and caches it.

## Done means

- The Engine can be run from a unit test with no database and no network.
- Stopping the Model Provider affects only requests that need a model
  call in Flows 1, 3 (AI path) and 5, each with a visible message.
- The model is never given tools and never reads the Store. It receives
  lists in the prompt and returns JSON.
