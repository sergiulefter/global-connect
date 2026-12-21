# Models

## Managed Mac

The public site and local development can use the same Mac Studio.
The [app](https://globalconnect.sergiulefter.com/app) runs on Cloudflare.
The Mac runs the models. The standalone manager lives in
`~/model-residency` under each service owner on the Mac. It works without
a Git remote or a running laptop. A separate laptop copy named
`mac-model-residency` holds source and documentation. Runbooks, service
owners, launchd labels, private ports and rollback steps are in the
Mac's `~/model-residency/README.md`. Keep the manager and machine-specific
files outside the public app repository.

### What loads and when

| Page with Local AI enabled | System prompts requested | MLX worker | Normal idle release |
|---|---|---|---|
| Ask (`/app`) | Interpret | Gemma 4 31B | 30 minutes |
| Ask (`/app`) | Pitch | Gemma 4 26B A4B | 20 minutes |
| Edit (`/app/edit`) | Extract | Same 26B worker | 20 minutes |
| Landing (`/`), Manual Mode or hosted session | None | None requested | Existing idle timers continue |

Both models use 8-bit weights with thinking off. Opening Edit alone
does not prepare Pitch. Ask and Edit can keep the same worker loaded
with different prompts. Multiple tabs share workers. Closing a tab
stops its renewals. It cannot evict another tab's prompt.

1. After restoring the AI Switch and confirming the Model Provider,
   [the page layout](../../src/app/app/layout.tsx) renews on entry,
   return to the tab and every 60 seconds. A suspended tab may miss
   renewals. Loading the page does not wait for inference.
2. [The preparation route](../../src/app/api/ai/prepare/route.ts)
   reads current Active Data and the Bucharest date. The browser sends
   only the page. The [model client](../../src/server/ai/modelClient.ts)
   sends the required system messages through the authenticated gate.
3. The manager starts a missing worker and checks each exact prefix.
   Concurrent requests for the same prefix share preparation. A missing
   RAM entry triggers a one-token warm-up that can restore from SSD.
   A real request can also start the worker before a heartbeat arrives.
4. Idle time counts from the last request, preparation or renewal.
   Workers stay loaded during work. Memory pressure can shorten idle
   time to two minutes, with four minutes of protection after a renewal.
   A worker exit releases its weights and RAM cache. The gate and
   managers remain available.

### Why a saved prompt can still require warming

| State | What the next request needs |
|---|---|
| Cold, no usable snapshot | Load weights, process the full prefix, save it and generate |
| Cold, SSD hit | Load weights, verify and restore the prefix, process any date section, then generate |
| Weights loaded, prefix absent from RAM | Restore the prefix and apply the current date section if available, otherwise process the full prompt |
| Hot | Use the exact prefix in RAM and process the request |

**No time expiry** means an unchanged snapshot can survive an idle
exit. Each cache holds up to three Interpret versions and one each
for Extract and Pitch. New versions can evict older ones. A developer
branch has no separate namespace or reserved production slot. Identical
prompts can be shared across branches. A different Extract or Pitch
version can replace the only slot for that job.

[Interpret](../../src/server/ai/interpretPrompt.ts) and
[Extract](../../src/server/ai/extractPrompt.ts) include approved lists,
today's date in `Europe/Bucharest` and a table of periods. The app
always sends the full system message. For these two jobs the managed
Mac saves the unchanged instructions and lists through the `# Today`
heading on SSD. The saved token sequence stops before the date value.
The date and period table remain part of the system message. The worker
processes them before reporting that the complete prompt is ready in
RAM. [Pitch](../../src/server/ai/pitchPrompt.ts) puts the date in the
user message and keeps its complete system prefix on SSD.

At midnight the next renewal or request supplies the new Bucharest
date and periods. A date change alone can reuse the same SSD entry,
even after an idle exit or several days with no visitors. No midnight
job, laptop watcher or scheduled GPU work is required. A new complete
prompt can occupy a RAM slot without creating a new SSD version. An
unchanged hot prompt skips this work entirely. Concurrent calls for
the same full message share preparation.

For example, the first visitor after midnight may have to wait for
weights to load, a snapshot to be read and the date section to be
processed. The earlier 70–80 second Interpret trial measured a full
rebuild. That can still happen after a change to instructions or lists,
eviction, a failed save or an incompatible snapshot. A Data Version
change alone need not affect the prefix when the lists stay identical.
For a demo, open Ask and check for `ready`. Prepare Edit separately.

SSD entries require the exact job, saved prefix text and tokens, model
snapshot, template options and runtime versions. Never substitute
yesterday's full prompt. If the date boundary cannot be verified,
use exact full-message caching. A missing, incompatible or damaged file
falls back to processing the prompt. A failed write leaves RAM usable.
Only system segments are saved. User questions and completions stay
out of these snapshots.

**Recent requests in RAM.** In addition to its three protected system
prompts, the managed 31B Interpret worker keeps up to two ordinary MLX
sequences. User and assistant sequences share that limit, so a single
exchange can occupy both slots. The 26B worker keeps eight ordinary
sequences alongside its protected Extract and Pitch prompts. Evicting
request history leaves the protected prompts and SSD snapshots intact.
See the [Interpret memory comparison](#interpret-memory-comparison).

**Answer reuse is independent.** With `INTERPRET_RESPONSE_CACHE=false`
(the default), repeating a finished question requests fresh generation.
Simultaneous identical calls can still share work within an app process.
The optional completed Interpret cache and the separate Pitch cache
live in app memory. See [AI jobs and cache keys](../01-architecture/ai.md).

### Configuration and deployment

- Use the model IDs in [the example environment](../../.env.example).
  For managed Local AI set `LOCAL_MODEL_MANAGER=true` on each app server.
  The example defaults to `false` for other providers. Restart local
  Next.js after changing its environment. With the flag off, ordinary
  calls can still wake the Mac but wait under the normal request timeout.
- The two Local base URLs end in `/v1`. An SSH tunnel can forward each
  manager separately. Remote app servers use the same authenticated
  Tailscale Funnel gateway in [the example environment](../../.env.example)
  for both URLs. It routes by model ID. Obtain `LOCAL_API_KEY` privately.
  Keep credentials out of Git.
- For production use the `globalconnect` Worker runtime settings, including
  `LOCAL_MODEL_MANAGER`. Follow [Public deployment](../01-architecture/stack.md#public-deployment).
  Check the active version with `npx wrangler deployments status` and
  verify the page requests below. A Git commit alone cannot confirm
  deployment. Deploying the app leaves the Mac installation untouched.
- The laptop uses `AI_TIMEOUT_MS=30000`. The client default is 20000.
  Check the target environment separately. For a managed request, only
  HTTP 202 with exactly `{"state":"preparing"}` permits waiting for
  preparation. The client polls with the system prompt every 2.5 seconds
  for up to four minutes, then submits once more with the normal answer
  timeout. A transport failure never authorizes replay. See
  [Local model preparation](../01-architecture/ai.md#local-model-preparation).

### Verify without changing Active Data

1. To inspect without waking anything, use the passive health checks
   in the Mac README. The app's `GET /api/ai/status` runs inference on
   both models. Reachability alone cannot confirm a particular prefix.
2. With Local AI on, open Ask or Edit and inspect `POST /api/ai/prepare`
   in the browser's Network panel. For a deliberate warm-up of both pages
   through the app, run the following against the intended deployment.
   These calls can start models. They do not create Proposals.

   ```sh
   origin=https://globalconnect.sergiulefter.com
   curl -fsS -H 'Content-Type: application/json' --data '{"page":"/app"}' "$origin/api/ai/prepare"
   curl -fsS -H 'Content-Type: application/json' --data '{"page":"/app/edit"}' "$origin/api/ai/prepare"
   ```

3. A page is `ready` when all its requested prefixes are in RAM. For
   `preparing`, wait and check again. For `disabled`, check the provider
   session and manager flag. A 404 suggests the route is missing from
   the deployment. For `ai_unreachable`, check the Store, gateway,
   model settings and manager logs. Check for no page renewals on
   Landing and in Manual Mode.
4. Follow [AGENTS.md rule 17](../../AGENTS.md#3-hard-rules) for live
   tests. Use `npm run ai:check` for Interpret on the same settings
   and Dataset. Warm Pitch and Extract separately through the model
   client. Never use `POST /api/ai/extract` as a health check because
   it stores pending Proposals. Recheck after a change of date or data.
5. For a slow call, separate startup, prefix processing, queue time,
   generation and validation retries. Look for `GC SSD restored`,
   `GC pinned` and `GC hit` with the expected token count. A saved file
   or running process alone proves neither a hit nor a latency bound.
   GPU scheduling is separate from memory management. Check the private
   scheduler notes before assuming throttling is active. A busy GPU
   alone does not identify which job is running.

### Prompt checks before benchmarks and review

Follow these steps for changes to prompts, lists included in prompts,
models or model settings on the managed Mac. Complete them even when
no benchmark is planned. Check every affected job, including both
Extract and Pitch when their shared model changes.

1. **Prepare the revision under test.** Use the [preparation calls](#verify-without-changing-active-data)
   with `origin` set to the app running that revision. Use the intended
   model settings, current Active Data and Bucharest date. Wait for
   `ready` on Ask for Interpret and Pitch or Edit for Extract. Repeat
   for both pages if needed. A production call cannot verify an
   undeployed change.
2. **Verify SSD storage separately.** A `ready` response proves RAM
   readiness only. Check the Mac worker logs for `GC SSD saved` or
   `GC SSD restored` for the job during preparation. A RAM hit may
   produce neither. In all cases verify the current snapshot against
   the expected prefix, especially when other branches share the Mac.
   Use the installed manager's `mlx/pin_store.py` for the token boundary
   and `mlx/ssd.py` for the key. Compute it from the worker runtime,
   job, prefix text and tokens. Check that the file's `prefix` metadata
   equals that key and its SHA-256 equals the filename suffix. Use
   read-only checks. Never clear a cache or restart a worker to prove
   persistence. A date-only change can reuse an existing snapshot.
3. **Run live checks only after verification.** Follow rule 17 and
   the job-specific checks above. Exclude preparation and cached
   answers from model timings. If the prompt, lists, date or settings
   change, repeat preparation and verification before measuring again.
4. **Leave production ready.** Before review or handoff, close your
   development tabs to stop renewals. Repeat steps 1 and 2 against the
   active production deployment for every job you prepared. Check
   production last, even if a test failed. A different production
   Extract or Pitch prefix can replace the branch's only snapshot.
   Record that replacement and prepare the branch again before retesting.
   If deploying, repeat these checks once the new revision is live.
5. **Report the result per job.** Include the revision or deployment,
   Data Version, Bucharest date, RAM readiness and SSD verification for
   the tested revision and production. If access or evidence is missing,
   mark the affected checks incomplete and explain why. Skip unverified
   benchmarks and do not claim readiness for review. Keep credentials,
   prompt text and model answers out of the report.

### Deployment record and timing

On December 16, 2026, [app commit 8c4802f](https://github.com/sergiulefter/global-connect/commit/8c4802fc5d65178420d68b3209a327163dff9656)
was deployed as Worker version `a6a8e298-6e7d-4ced-8a70-073cda13ccd4`.
Both pages returned `ready` in production. Landing and Manual Mode sent
no preparation calls. An Interpret check returned the expected INNA Anchor.

The [lifecycle measurements](#december-16-2026-lifecycle-measurements)
and [SSD comparison](#december-16-2026-ssd-restart-comparison) were
one-time exceptions to the warm-only rule. Both predate the change to
save the stable prefix separately. See the [date rollover test](#date-rollover-test)
for the managed path after that change. In the first table “warm”
means weights only, with no usable snapshot. For routine testing the
exact system prompt must already be hot. Neither the 8.87-second restart
sample nor the five-second target is an upper bound. An immediate paste
can overlap startup. Browser polling, network time, GPU contention and
answer length affect the wait.

## Standalone workers and historical setup

Managed workers skip automatic replay of old prompts. The older standalone
launcher warms the last saved system message per job at startup. The
following patch applies to the existing pinning extension on an older
installation. Check the installed version before applying it. The managed
Mac already includes the patch.

[The worker patch](mlx-warmup.patch) targets the existing Mac prompt
cache extension for MLX-LM 0.32.2. In `~/global-connect-llm`, back up
the Python files in `prompt-cache`, check the patch with
`patch --dry-run -p1 < mlx-warmup.patch`, then apply with
`patch -p1 < mlx-warmup.patch`. Run
`HF_HUB_OFFLINE=1 .venv/bin/python prompt-cache/test_protection.py 8090`
and repeat for 8092. Restart one idle worker at a time using its existing
command. Check for `GC pinned` and a subsequent `GC hit` in its log.
Restore the backup and restart that worker to roll back.

The hosted fallback is any provider with an OpenAI-compatible endpoint,
with a paid key ready in `.env.local`.

## Choosing the models (before the event)

On December 10 and 12, 2026 the team chose the 31B model for Interpret
after it passed 20 of 20 questions in about seven seconds per answer.
The 26B passed 17 of 20 in about two seconds. Pitch took about 3.5
seconds on the 26B and 10 to 16 seconds on the 31B. The event plan
allowed a spare machine and switching Extract to the 31B through
`LOCAL_FAST_MODEL` if needed. That setting also affects Pitch.

Testing is done by hand, in the model server's own chat window or with a
single request tool. No project code is written for it.

Test set, written by the team and kept in this folder as `test-set.md`:
- 20 questions for Interpret, 10 Romanian and 10 English, each with the
  expected Query fields. Start from the examples in `ai.md`. Cover every
  Anchor kind that has records, a question with no Anchor, and both Result Types.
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
Run `npm run test:catalogue` for the 90 manual cases, then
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
120 seconds for initial preparation in this process only. The second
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

## Date rollover test

On December 16, 2026 the Mac saved each stable prefix using Data
Version 5. Each worker then restarted before receiving a synthetic
request with December 17 supplied to the normal app prompt builder.
The Mac clock stayed unchanged. Both jobs correctly interpreted “the
next two months” as December 17, 2026 through February 17, 2027.
Extract produced one draft in memory. No Proposal was stored.

| Job | Tokens restored from SSD | System tokens processed after restore | SSD read and validation | Time to validated result |
|---|---:|---:|---:|---:|
| Interpret | 16,506 of 16,698 | 192 | 1.058 s | 14.067 s |
| Extract | 14,726 of 14,918 | 192 | 0.274 s | 6.568 s |

These are individual measurements under a one-time exception. They
include startup, managed preparation polling, generation and validation
through the model client over SSH. They exclude the Store read, public
network and browser. The older SSD comparison used different inputs
and skipped managed polling. The evidence for reuse is the worker log
showing the same saved prefix restored and a new full prompt hash pinned.
For routine testing, prepare the exact current prompt first.

## Interpret memory comparison

On December 17, 2026, we reduced the managed 31B worker's ordinary
MLX cache from 17 sequences to 2 on the Mac Studio. Both runs used
Data Version 7 and the same 19,533-token Interpret system prompt.
After the restart, all three protected prefixes restored from SSD.
We verified that the three snapshot files had identical checksums
before and after the change.

| Interpret measurement | Before | After |
|---|---:|---:|
| Ordinary sequences at capacity | 17 | 2 |
| Protected system prompts in RAM | 3 | 3 |
| 31B process memory footprint after the run | 86.74 GiB | 45.32 GiB |
| Median across five hot requests | 4.04 s | 4.31 s |
| Median across the four distinct questions | 4.19 s | 4.19 s |
| First question repeated at the end | 3.80 s | 4.31 s |

We timed four different questions followed by a repeat of the first,
in the same order on both runs. Timing started after preparation and
included model generation and validation through the app's model client.
Each request made one model call. All five validated results matched
their counterparts. On the repeat, MLX reused 19,557 input tokens before
the change and 19,533 afterward. The system prompt still hit in full.

The macOS footprint of the Interpret process fell by **41.4 GiB** in
these samples. The restart could also have released other allocations.
The difference is a measured process-level change, and the five timings
per run are too few to establish a latency guarantee.

## Repeatable catalogue evaluations

Point `APP_ORIGIN` at the build being evaluated. Disable completed Interpret
response caching on that server. The default port is 3000. No request goes
to the Extract endpoint, which creates Proposals.

```sh
npm run test:catalogue
npm run test:catalogue -- --live --report=/tmp/local.json
npm run test:catalogue -- --live --suite=scenarios --variant=all
npm run test:catalogue -- --live --cases=88,90 --variant=en
```

The default checks 90 structured factual Queries against the running
Engine. With `--live` the runner sends only the question and any actual
prior Query to Interpret. Local runs wait for Ask readiness before starting.
Use `--suite=catalogue`, `--suite=scenarios` (17 editorial cases and
3 additional controls), or `--suite=all`. Variants are `ro`, `plain` (Romanian without diacritics),
`en` and `all`. Case numbers are one-based within each selected suite.
The catalogue keeps its original IDs 1–75 and 86–100. The ten fictional Brand
cases 76–85 were retired. For example, `--cases=97` still checks film appearances.

For an explicitly budgeted hosted run, supply `EVAL_HOSTED_PASSWORD`
privately to the process and select `--provider=hosted` or `--provider=both`.
Only send the password to a trusted app origin. Each provider has a separate
session. The report excludes credentials. Keep reports outside Git.

A strict factual pass requires the same Query (ignoring Skill order), the
same Talent IDs and the same supporting evidence. The separate
`sameFilters` diagnostic recognizes equivalent conjunctions of Skills,
single profile filters and internal status. It never changes the pass
criterion. OR, NOT and historical filters stay distinct. Inspect
disagreements even when the people currently coincide. Time per case
includes app requests, Engine and any preceding turn. A model
timeout or invalid output fails its case. The runner reports the error
separately, continues and returns a failing exit status. A version change invalidates the run. A safe pause records
a limitation. It does not show support for the requested feature.
The two revision probes use a fixed preceding idea and check the names,
required wording and explicit exclusions. Read the resulting text to evaluate creative quality.
The command exits nonzero for failed checks.

### Local catalogue review on 18 December 2026

On Data Version 8, the live Romanian run at `eef3fa7` completed all
100 questions without errors. Intent and referenced identities agreed
on all 100. The same Talents came back for 99, the same evidence for 98
and the exact Query for 25. Applying the separate filter comparison to
those Queries found 97 equivalent filters. In particular, case 95
expressed both Skills as conditions and returned the expected evidence.

The three filter disagreements were reviewed individually.

- Case 91 excluded 18 External Talents from a roster of 44. After the fix,
  separate Romanian and English reruns both returned all 44, the expected
  evidence and the exact Query.
- Case 92 added an internal-only restriction to a Division that already
  excludes External Talents. Results and supporting evidence agreed.
- Case 97 returned the same six Talents. The original reference used a
  Skill. The approved reference now requires film cast credits for an
  appearance. This change does not revise the historical run above.

The additional live scenarios exposed a ranking response to a Skill
question and a previous collaborator carried into an independent English
question. The first English attempt also hit a model timeout. After the
intent fix, eight of nine scenarios returned the expected results. After
the context fix, all three variants of scenario 20 returned the correct
Talents and evidence in a targeted rerun. Across the latest checks, the
three group cases passed strictly. The six factual cases returned the
expected evidence and equivalent filters but expressed the two Skills
through conditions. Their exact Query checks still fail.
