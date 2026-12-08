# Models

## Setup

- The model runs at home on the Mac Studio, behind a server that offers the
  OpenAI-compatible chat completions API (several common local model
  servers do).
- The second machine runs the same or another model as a spare.
- The laptop reaches it through an SSH tunnel, so that
  `LOCAL_BASE_URL` is `http://localhost:{port}/v1`.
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

1. Open the tunnel; check `GET /api/ai/status`.
2. If the venue network blocks it, use a phone hotspot for the tunnel.
3. If the local model is unreachable for more than 5 minutes, set
   `MODEL_PROVIDER=hosted`, restart, continue. Decide once; do not switch
   back and forth during the demo.

## Done means

The table above is filled in, the checklist was done on Saturday morning,
and the demo script has passed once on each of local and hosted.
