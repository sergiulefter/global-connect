# Models

## Setup

- The models run at home on the Mac Studio, behind servers that offer the
  OpenAI-compatible chat completions API (several common local model
  servers do). Two servers, one model each, so each keeps its model
  loaded and its prompt cache: Gemma 4 31B (8-bit) for Interpret, Gemma 4
  26B A4B (8-bit) for Pitch and Extract, both with thinking off. Chosen on
  2026-12-10 and 12 from the Interpret test: the 31B got 20 of 20 in about
  7 s, the 26B 17 of 20 in about 2 s; a Pitch takes about 3.5 s on the 26B
  and 10 to 16 s on the 31B. If Extract fails its test on the 26B, it moves
  to the 31B by changing `LOCAL_FAST_MODEL`.
- The second machine runs the same or another model as a spare.
- The laptop reaches them through an SSH tunnel with one port per server,
  so that `LOCAL_BASE_URL` and `LOCAL_FAST_BASE_URL` are
  `http://localhost:{port}/v1`.
- Teammates without access to the Mac reach both servers through one
  Tailscale Funnel address on the Mac,
  `https://admins-mac-studio.tailcacdf9.ts.net:10000/v1`, used for both
  `LOCAL_BASE_URL` and `LOCAL_FAST_BASE_URL`. Behind it, a small gate
  accepts only requests with the team's key (`LOCAL_API_KEY`, shared
  privately, never in the repository) and sends each request to the
  server of the model it names. Only that port is public; nothing else on
  the Mac is reachable.
- After a server starts, one question warms it up: the first question
  reads the whole prompt (about 18 s on the 31B); later ones reuse the
  server's prompt cache, which has no time limit and is lost only when the
  server restarts.
- The hosted fallback is any provider with an OpenAI-compatible endpoint,
  with a paid key ready in `.env.local`.

## Choosing the models (before the event)

Testing is done by hand, in the model server's own chat window or with a
single request tool. No project code is written for it.

Test set, written by the team and kept in this folder as `test-set.md`:
- 20 questions for Interpret, 10 Romanian and 10 English, each with the
  expected Query fields. Start from the examples in `ai.md`. Cover all
  five Anchor kinds, a question with no Anchor, and both Result Types.
  The prompt used for the test carries the full lists (40 Talents, 60
  Projects, 10 Brands), because the list length affects accuracy and
  speed.
- 10 texts for Extract with expected changes. Include 2 with nothing to
  extract.
- 5 Opportunities for Pitch, in Romanian.

A model passes when:

| Check | Pass mark |
|-------|-----------|
| Interpret: all expected fields exactly right | at least 18 of 20 |
| Extract: expected changes exactly right | at least 9 of 10 |
| Output is valid JSON on first answer | at least 28 of 30 |
| Pitch reads as natural Romanian, judged by the producer | at least 4 of 5 |
| Pitch contains no fact that was not in the input, including what the model knows about the real person | 5 of 5 |
| Speed on the Mac Studio | targets in `demo-script.md` |

Record the results:

| Model | Machine | Interpret | Extract | Valid JSON | Pitch | Speed | Chosen as |
|-------|---------|-----------|---------|------------|-------|-------|-----------|
|       |         |           |         |            |       |       | local     |
|       |         |           |         |            |       |       | spare     |
|       |         |           |         |            |       |       | hosted    |

If no local model passes, the hosted model becomes the default and the
pitch says so honestly.

## Before leaving home on Saturday

1. Model server running, set to start again after a restart.
2. Sleep disabled on both machines.
3. Tunnel tested from a phone hotspot, not from the home network.
4. Hosted key tested with one request.
5. Someone at home, or a remote power option, if a machine must be
   restarted.

## At the venue

1. Open the tunnel; check `GET /api/ai/status` (both models reachable);
   ask one question to warm up the Interpret model.
2. If the venue network blocks it, use a phone hotspot for the tunnel.
3. If the local model is unreachable for more than 5 minutes, set
   `MODEL_PROVIDER=hosted`, restart, continue. Decide once; do not switch
   back and forth during the demo.

## Done means

The table above is filled in, the checklist was done on Saturday morning,
and the demo script has passed once on each of local and hosted.

## Cumulative Dataset evaluation

Run the app on localhost:3000 or set APP_ORIGIN to its origin.
Run `npm run test:catalogue` for the 100 manual cases, then
`npm run test:catalogue -- --live` with Interpret response caching disabled.
The latter sends each Romanian question independently via the application's
Interpret endpoint. Inspect both Query differences and exact Talent sets.
Timing includes the HTTP requests and Engine. Stop on provider outages.
Use the normal demo time targets and report measured accuracy separately.
