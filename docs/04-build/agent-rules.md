# Working procedure for coding agents

`/AGENTS.md` holds the rules. This file holds the steps to follow for every
piece of work. The human tells you what to build in the conversation; there
are no written task files.

## Before writing code

1. Restate what you were asked to build in one sentence.
2. Find the part in the reading map of `plan.md` and read those docs fully.
   If the request covers no part in the map, ask which docs apply.
3. Check the build order in `plan.md`. If something the part needs does not
   exist yet, say so and stop.
4. Write a short plan: files you will create or change, in order.
5. List anything the docs do not answer. If the list is not empty, stop and
   ask. Do not start.

## While writing

1. Build only what was asked. Do not improve things outside it.
2. Shared shapes (Query, Opportunity, Proposal, errors) are defined once in
   `src/shared/` and imported everywhere. Do not change them without the
   human's agreement.
3. Add the translation keys in both files in the same change.
4. Engine code and proposal-applying code get unit tests in the same change.
5. Keep files under about 200 lines; split by responsibility, not by size.
6. Comments explain why, not what.

## Before saying it is done

1. Run `npm run typecheck`, `npm run lint`, `npm test`. Fix what fails.
2. Open the screen you changed at 375 px and at 1440 px.
3. Go through every "Done means" line of the docs you read and state for
   each: true, or not done and why.
4. For changes to prompts, their lists, models or model settings on the
   managed Mac, complete the [prompt checks](../05-ops/models.md#prompt-checks-before-benchmarks-and-review)
   before review or handoff, even when skipping benchmarks.
5. Report in this form:
   - What was asked
   - Files changed
   - Checks run and results
   - For each affected AI job, RAM and SSD checks for the tested
     revision and production, including any incomplete verification
   - "Done means" lines: true / not done
   - Questions or risks

## When something fails twice

Stop. Report the exact error, what you tried, and what you think the cause
is. Do not try a third different approach without the human.
