# Risks

| # | What can fail | Sign | Prepared response |
|---|---------------|------|-------------------|
| 1 | Home internet or model machine down | `/api/ai/status` not reachable | Spare machine, then hosted provider (`models.md`) |
| 2 | Venue network blocks the tunnel | Tunnel does not open | Phone hotspot |
| 3 | Model returns wrong Query on stage | Wrong Filter Chips | Driver fixes the chips by hand; speaker says "and you can always correct it" |
| 4 | Model is slow on stage | Progress line over 6 s | Pitch for the demo cards was opened once before going on stage (cached) |
| 5 | Everything AI fails on stage | Error Notices | Turn the AI Switch off, continue with the Anchor select, the filters and the form on the Talent page; the product still completes the loop |
| 6 | App or laptop fails on stage | – | Backup video; second laptop with the repo cloned, seeded and tested |
| 7 | Data left in a wrong state by rehearsals | Results differ from the script | Remove demonstration unavailability through an approved Proposal |
| 8 | Behind schedule at 17:00 | Loop not working | Skip the extras, finish the Loop (`plan.md`); protect the table version |
| 9 | Two developers change the same file | Merge conflicts | Shared schemas done first and then frozen; small commits; pull before starting each part |
| 10 | Weak agent invents structure or names | Unknown terms in code | `AGENTS.md` rules; review against the glossary before merging |
| 11 | A public fact in the Dataset is wrong | Juror corrects a collaboration or a Project | The producer checks every fact against its source before the event (`dataset-template.md` rule 7) |
| 12 | Juror asks "how do you know the score is right?" | – | Answer: the score is explainable, each point is shown; on real data it is validated by the backtest method (roadmap slide) |
| 13 | Scope is larger than the time | Checkpoints of `plan.md` missed at 14:00 or 17:00 | Before 20:00, follow the order in `plan.md`; for the final, cut in its cut order; the demo uses one Project Anchor and one `groups` question only |
| 14 | Juror asks "can artists see each other's fees?" | – | Answer: this build has one view for the marketing team; an artist view that hides Fees and Exclusivity is on the roadmap slide |
| 15 | The Dataset is too thin for a new field | The same value on every card | Producer reviews Skills, Roles and Persona for the Talents used in the demo (`dataset-template.md`) |
| 16 | Juror takes a Demonstration Value as real | Question about a real person's Fee or availability | The presentation names the Demonstration Values; the speaker repeats it |
| 17 | Pitch adds what the model knows about a real person | A fact in the Pitch that is not in the data | Forbidden by the prompt (`ai.md`); checked in the model tests (`models.md`) |
| 18 | Venue internet is down at setup or build | `npm install` or the font download fails | Phone hotspot; run `npm install`, `npm run dev` and `npm run build` once early on Saturday morning while the network works |
| 19 | The projector washes out the dark theme | Grey text and glass edges hard to read from the room | Check the Ask screen on the venue projector at setup; essential text never uses `text-subtle`; raise projector brightness |
| 20 | The moving background or the Globe stutters on the demo laptop | Low frame rate on the Globe | Run the demo once on that laptop, plugged in; turn on "reduce motion" in the system settings to stop all ambient motion |
| 21 | A table demo leaves B unavailable for the next juror | B missing in T1 | "Between jurors" after every table demo |
| 22 | A change made during the preliminaries breaks the table version | Results or screens differ from the last rehearsal | From 19:30 until the preliminaries end, the demo laptop stays on the frozen commit; work continues on the other laptop and reaches the demo laptop only after the preliminaries |
| 23 | The venue network is slow at 20:00, with about 380 teams on it | Interpret over 4 s at 19:00 | At 19:00, at the venue, time the step 1 question on the local and on the hosted provider, keep the faster one, phone hotspot ready; no switch during the preliminaries (`models.md`, "At the venue") |
| 24 | A juror comes while the team lead is away | – | The producer does the table version alone; rehearsed alone at least once before 19:30 |

## Before the preliminaries (19:30)

1. Items 1 to 4 of "Before going on stage".
2. The demo laptop is on the frozen commit, plugged in, notifications off,
   screen brightness at maximum.
3. A terminal is open in the project folder for `npm run db:up`.

## Between jurors

1. Remove the demonstration unavailability through a Proposal. Do not restart the server: the
   cached Pitch lives in its memory.
2. Ask screen: clear the filters, empty Composer, no card open.

## Before going on stage

1. `npm run db:up`.
2. Language Romanian, AI Switch on, Ask screen, no Query (clear `localStorage`).
3. `/api/ai/status` reachable; provider decided.
4. Run the step 1 question, open and close the B and E cards once, then clear filters.
5. Backup video open in another window.
6. The Ask screen checked on the projector (risk 19).
