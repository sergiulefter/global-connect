# Models

## Setup

With the optional standalone Mac manager, the public gate and
SSH ports stay in place while MLX workers can exit. Ask keeps the 31B
Interpret and 26B Pitch workers loaded. Edit needs only the 26B worker
and warms Extract. Renewals use the exact current prompts, including
changes to the Bucharest date and approved lists. A managed worker skips
automatic replay of old prompts at startup. The replay instructions below
apply to standalone workers. Stopping a worker clears its in-memory caches.
Allow 30 minutes idle for Interpret and 20 minutes for the shared fast
worker. Never unload during a request or preparation.

Managed workers can restore the processed system prefix from private
SSD storage on the Mac. Look it up only when that exact prompt is
requested. Require the same job, model snapshot, runtime, template
settings, system text and token sequence. Check integrity before loading.
Keep at most three Interpret versions and one each for Extract and Pitch,
with no clock expiry. A missing, incompatible or damaged entry uses
normal preparation. A failed disk write must leave generation available.
Never persist user inputs, completions or full conversations in this cache.
An SSD hit still requires loading the model weights after an idle exit.
This is independent of completed answer reuse.

For the approved one-time SSD comparison, use the same synthetic input
on a fresh worker with no saved prefix and after restarting with the
saved prefix. Measure through the model client, check the worker logs
and validate the answers without writing to the Store. Use the usual
warm-only procedure for all other testing.

For the approved December 16 lifecycle experiment only, compare a stopped
worker (cold), a loaded worker without the job's prefix (warm), and a
loaded worker with that prefix cached (hot). Use synthetic inputs, the
model client and read-only data. Disable answer reuse and check cache
events separately. This does not change the usual warm-only testing rule.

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
- The Mac protects up to three Interpret system messages and one each
  for Extract and Pitch. These have no time limit. A new version replaces
  the least recently used one when the slots for that job are full.
  At startup each standalone worker warms the last saved system message
  for each job. Only system messages are saved for standalone replay.
- Local and deployed apps use the same Bucharest calendar day. When the
  day, instructions or lists change the system message, the first normal
  request warms it. Concurrent requests for that exact cold message wait
  until the worker caches the prefix or the first attempt fails. They
  keep separate inputs and answers. The worker limits this wait to 240
  seconds and returns HTTP 503 if the prompt is still cold. The app's
  own timeout still applies and can end a request much sooner.

  [The worker patch](mlx-warmup.patch) targets the existing Mac prompt
  cache extension for MLX-LM 0.32.2. In `~/global-connect-llm`, back up
  the Python files in `prompt-cache`, check the patch with
  `patch --dry-run -p1 < mlx-warmup.patch`, then apply with
  `patch -p1 < mlx-warmup.patch`. Run
  `HF_HUB_OFFLINE=1 .venv/bin/python prompt-cache/test_protection.py 8090`
  and repeat for 8092. Restart one idle worker at a time using its existing
  command. Check for `GC pinned` and a subsequent `GC hit` in its log.
  Restore the backup and restart that worker to roll back.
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

If no local model passes, unlock the hosted model on the demo browser
and say so in the pitch. New browsers still start on Local.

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
3. If the local model is unreachable for more than 5 minutes, select LLM
   and enter the hosted access password. For the public demo configure
   `HOSTED_ACCESS_PASSWORD` as a Worker secret. Use a long random value
   and rate-limit POST /api/ai/provider at the edge as well. In-memory
   limits are local to a single Worker instance.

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

## Before the jury

Run `npm run ai:check` on the machine with the same model settings as
the demo. The command uses the current Neon Dataset and Bucharest date.
It checks both models and exercises Interpret twice with the exact app
prompt, without caching an answer or changing the Store. It allows up to
120 seconds for the initial cold call in this process only. The second
call must run under the configured app timeout. Repeat after changing
the provider, lists, date or system instructions. This does not change
the timeout of any app or guarantee a remote worker will stay warm.

## December 16, 2026 lifecycle measurements

Mac Studio M3 Ultra, 256 GiB, Data Version 5. All 15 timed calls
returned validated results. The table shows seconds to a validated
answer. A cold trial includes process startup and the first prompt. A
warm trial follows a minimal model status call on a fresh process, so
the weights are resident and the job's prompt is absent. Hot trials
reuse the exact system prefix with three different inputs.

| Job | Cold, one trial | Warm, one trial | Hot, median | Hot, range |
|---|---:|---:|---:|---:|
| Interpret | 78.56 | 71.75 | 4.04 | 4.00–6.40 |
| Pitch | 8.84 | 4.71 | 3.92 | 3.86–4.28 |
| Extract | 18.09 | 9.93 | 1.55 | 1.50–1.56 |

Each trial used an isolated MLX worker with the standard model, template,
cache settings and pinning extension over SSH. Cold and warm used the
same input for each job. Hot calls used other inputs to avoid a cached
user message. The model client validated each answer. Interpret ran
without answer reuse, Pitch cleared its answer cache between trials and
Extract only created in-memory drafts. Store reads and browser rendering
are outside the timings. Model files were already on disk. A stopped
process can still benefit from the operating system's file cache.

The 16,698-token Interpret system prefix dominates startup time. In the
running app a search submitted during preparation waited through the
first warm-up, then returned the expected INNA Anchor. A separate
`npm run ai:check` reported 6.54 seconds for its warm casting question.
These samples do not establish an upper bound or a five-second guarantee.

## December 16, 2026 SSD restart comparison

On the same Mac and Data Version 5, each job ran once from a stopped
worker with no saved prefix and once from another stopped worker with
the new snapshot. The first call in each pair used the same input.
Each first call was followed by a different input on the loaded worker.
All 12 answers passed validation. Times are seconds.

| Job | First answer, build and save | First answer, restore | Restore step alone | Next answer after restore |
|---|---:|---:|---:|---:|
| Interpret | 77.018 | 8.871 | 1.135 | 6.285 |
| Extract | 13.644 | 4.987 | 0.292 | 1.452 |
| Pitch | 8.732 | 7.625 | 0.195 | 3.859 |

The first-answer times include worker startup, generation and validation
through the model client over SSH to the Mac manager. They exclude the
Store read, browser, public network and page preparation polling. The
restore step is already included. The comparison used the ordinary chat
path with a longer test timeout and no completed answer reuse. No
Proposals were stored. These are individual process restarts. macOS
could keep files in memory between runs. A reboot was not measured.

The workers confirmed exact reuse of 16,698 Interpret, 14,918 Extract
and 1,869 Pitch tokens. The snapshots together occupied about 3.3 GiB.
All three prompts were then ready through the configured app connection.
The warm casting question in `npm run ai:check` took 6.60 seconds.
The SSD cache reduces restart cost. It does not accelerate generation
on a worker that already has the prompt in memory.
