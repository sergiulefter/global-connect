# Risks

| # | What can fail | Sign | Prepared response |
|---|---------------|------|-------------------|
| 1 | Home internet or model machine down | `/api/ai/status` not reachable | Spare machine, then hosted provider (`models.md`) |
| 2 | Venue network blocks the tunnel | Tunnel does not open | Phone hotspot |
| 3 | Model returns wrong Query on stage | Wrong Filter Chips | Driver fixes the chips by hand; speaker says "and you can always correct it" |
| 4 | Model is slow on stage | Progress line over 6 s | Pitch for the demo cards was opened once before going on stage (cached) |
| 5 | Everything AI fails on stage | Error Notices | Turn the AI Switch off, continue with the Anchor select, the filters and the form on the Talent page; the product still completes the loop |
| 6 | App or laptop fails on stage | – | Backup video; second laptop with the repo cloned, seeded and tested |
| 7 | Data left in a wrong state by rehearsals | Results differ from the script | `npm run db:reset` before every run |
| 8 | Behind schedule at hour 7 | Loop not working | Apply the cut order in `plan.md`; protect the demo script |
| 9 | Two developers change the same file | Merge conflicts | Shared schemas done first and then frozen; small commits; pull before starting each part |
| 10 | Weak agent invents structure or names | Unknown terms in code | `AGENTS.md` rules; review against the glossary before merging |
| 11 | A public fact in the Dataset is wrong | Juror corrects a collaboration or a Project | The producer checks every fact against its source before the event (`dataset-template.md` rule 7) |
| 12 | Juror asks "how do you know the score is right?" | – | Answer: the score is explainable, each point is shown; on real data it is validated by the backtest method (roadmap slide) |
| 13 | Scope is larger than 12 hours | Checkpoints of `plan.md` missed at hour 4 or 7 | Cut in the order of `plan.md`; the demo uses one Project Anchor and one `groups` question only |
| 14 | Juror asks "can artists see each other's fees?" | – | Answer: this build has one view for the marketing team; an artist view that hides Fees and Exclusivity is on the roadmap slide |
| 15 | The Dataset is too thin for a new field | The same value on every card | Producer reviews Skills, Roles and Persona for all 40 Talents before the event (`dataset-template.md`) |
| 16 | Juror takes a Demonstration Value as real | Question about a real person's Fee or availability | The presentation names the Demonstration Values; the speaker repeats it |
| 17 | Pitch adds what the model knows about a real person | A fact in the Pitch that is not in the data | Forbidden by the prompt (`ai.md`); checked in the model tests (`models.md`) |
| 18 | Venue internet is down at setup or build | `npm install` or the font download fails | Phone hotspot; run `npm install`, `npm run dev` and `npm run build` once early on Saturday morning while the network works |
| 19 | The projector washes out the dark theme | Grey text and glass edges hard to read from the room | Check the Ask screen on the venue projector at setup; essential text never uses `text-subtle`; raise projector brightness |
| 20 | The moving background or the Disc stutters on the demo laptop | Low frame rate on the Disc | Run the demo once on that laptop, plugged in; turn on "reduce motion" in the system settings to stop all ambient motion |

## Before going on stage

1. `npm run db:reset`.
2. Language Romanian, AI Switch on, Ask screen, no Query (clear `localStorage`).
3. `/api/ai/status` reachable; provider decided.
4. Run the step 1 question, open and close the B card once (Pitch cached), then clear filters.
5. Backup video open in another window.
6. The Ask screen checked on the projector (risk 19).
