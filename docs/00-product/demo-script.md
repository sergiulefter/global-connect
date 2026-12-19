# Demo script

**January 2027 demo:** this file describes the demo of 13 December 2026 and
no longer runs, because its Brands, Fees, Budget and unavailability left the
Dataset. The January demo has four scenarios, listed in
`pregatire/plan-minim.md`, "Scenariile, cum se prezintă". This file will be
rewritten on them at rehearsal.

Use the cumulative Dataset and automatic Entertainment profile. The first five are Drăcea (71), BRomania (69), Mădălin Cîrje (69), Codin Maticiuc (69) and George Tănase (67). The baseline profile reproduces Demo.csv. The full
script requires working Interpret, Extract, proposal approval and Pitch.

Length: 4 minutes. Driver: the non-technical team member. Speaker: the team
lead. Demo date: 13 December 2026, so "next month" is January 2027.

This is the demo of the final. The preliminaries on 12 December from
20:00 use the table version at the end of this file. It is made only of
steps of this script, so it needs nothing that this script does not. The
step 1 question gives the same period on both days: January 2027.

## Cast

The cast follows the Engine's ranking on `data/seed/` for the step 1 Query.
The letters are used in the rest of this file.

| Letter | Is | In the Dataset |
|--------|----|----------------|
| S | The Anchor of steps 1 to 4. An active video series with a host, Open Role guest, needed Skills, Audience Segments, Platform youtube and a Budget | A fost o Glumă cu Bordea și Micutzu (`prj_a_fost_o_gluma`) |
| H | A host of S, listed on the series itself. S has two hosts | Micutzu (`tal_micutzu`); the other host is Cătălin Bordea (`tal_catalin_bordea`) |
| B | First guest overall, internal, with a direct Connection Path and a Fee Unknown | Drăcea (`tal_dracea`), 71. Connection to Bordea through Mentorii |
| C | Second internal guest, second overall, and the intermediary on E's Connection Path | BRomania (`tal_bromania`), 69. With E on Miami Bici 2 and with H on Teambuilding 2 |
| E | External guest, fourth overall, with an indirect Connection Path to H | Codin Maticiuc (`tal_codin_maticiuc`), 69. Path E → C → H |
| X | A Brand for which one otherwise fitting Talent holds a competitor's Exclusivity (used only if a juror asks) | Brizzo Fizz (`brd_brizzo_fizz`); Killa Fonic holds the Exclusivity of its competitor Kolvano |

Rerun the step 1 Query after changes to the Dataset. The top three are one
point apart.

## What the Dataset must contain for this script

Never invent a public fact (who worked with whom, on which Project, in
which Division) to meet this list. Fields that are not public (Fees,
Budgets, unavailability) may be set with Demonstration Values. If no cast
meets the list with true public facts, the team changes this script.

1. B has a direct Connection Path to Bordea through Mentorii. E has a
   two-step Connection Path to H through C.
2. B has at least one Audience Segment that S does not have.
3. With the step 1 Query, B ranks first, C second and E fourth. With
   External Talents filtered out, B ranks first and C second.
4. B, C and E can all play the Role guest. S allows Returning Guests.
5. At the start, all candidates for step 1 pass the January 2027
   availability filter. Step 4 hides exactly one Talent after approval.
6. C's €2,500 Fee exceeds S's €1,500 Budget. Both are Demonstration Values.
7. B has no Fee. Its card shows the `fee_missing` Unknown.
8. With the step 5 Query, at least 5 groups are returned and the first one
   has three Talents from three Divisions.

## Steps

| # | Time | Driver does | Screen must show |
|---|------|-------------|------------------|
| 0 | 0:15 | Nothing. Speaker states the problem. | The Composer focused, no results yet; the Globe shows only the catalogue. AI Switch on, Romanian. |
| 1 | 0:35 | Clicks the Composer (it opens) and types: "Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?" | Filter Chips: Anchor = S, people, period = 1–31 January 2027, role = guest. Ranked cards, one person each, B first, each with "Fits: guest"; E carries the External mark. No paragraph of text. |
| 2 | 0:40 | Opens B to show the explanation, then E to show the Connection Path. Points to C's Risk on the list. | B shows eight Reasons, the direct link to Bordea, audience expansion, Persona, `fee_missing` and the labelled Pitch when backed by the model. E shows Codin Maticiuc → BRomania → Micutzu. C shows `over_budget`. |
| 3 | 0:20 | Closes the panel. Turns off "include external" by hand. | E disappears at once. No AI call. |
| 4 | 0:50 | Opens the Edit screen. Types in the Edit Box: "Drăcea nu este disponibil în următoarele două luni." Approves the Proposal and returns to Ask with External Talents still off. | First, a pending Proposal with before, after, Source and reason. After approval, B is gone, C is first and exactly one Talent is hidden for unavailability. C shows the over-budget Risk. |
| 5 | 0:35 | Types: "Găsește trei oameni din divizii diferite, care n-au mai lucrat împreună, pentru un serial video." | Chips: groups, size 3, different Divisions, never worked together, video series. Include External Talents to use all three Divisions. Cards now show groups of three. |
| 6 | 0:20 | Turns the AI Switch off. | Composer and Pitch hidden. Filters and results still work. |
| 7 | 0:25 | Nothing. Speaker closes: local models, data stays in-house, roadmap (artist view with private Fees, the group's own private data, backtest); says which values in the demo are Demonstration Values. | Results screen. |

## Speed targets

Confirmed by the tests in `05-ops/models.md`.

| Action                           | Target                             |
|----------------------------------|------------------------------------|
| Interpret (steps 1 and 5)        | under 4 s                          |
| Extract (step 4)                 | under 6 s                          |
| Pitch (step 2)                   | under 6 s, instant on second open  |
| Any filter change or approval    | under 0.5 s                        |

## The script passes when

1. Every "Screen must show" cell is true, in order, with no page reload and
   no developer intervention.
2. All speed targets are met.
3. The driver completes it alone after one walkthrough.
4. An approved removal of the demo unavailability returns the app to the state before step 1.

## If a juror asks

- "Can it start from a brand?" Type: "Pe cine putem propune pentru o
  campanie Brizzo Fizz?" The line "1 person not shown: exclusivity" appears.
- "Can it start from a person?" Open B's page and press "Find people for
  this".

## Table version (preliminaries)

Saturday 12 December from 20:00. Jurors come to the table, ask questions
and want a short presentation on the laptop screen: about 2 minutes (the
exact length is not announced). About 380 teams compete for 11 places, so
this version decides whether the full script is ever shown.

Driver: the producer. Speaker: the team lead when at the table, otherwise
the producer, who rehearses both roles. The steps are steps of the full
script; the "Screen must show" cell of that step applies.

| # | Time | Step | Driver does / speaker says | Screen must show |
|---|------|------|----------------------------|------------------|
| T0 | 0:15 | 0 | The producer states the problem with one real example from their own work with artists and brands. No invented figure. | Ask screen, Composer empty, no results |
| T1 | 0:25 | 1 | Driver types the step 1 question. | As step 1 |
| T2 | 0:35 | 2 | Driver opens E and points to the Connection Path through C. Speaker calls out C's Risk and says the Fee and Budget are Demonstration Values. | Codin Maticiuc → BRomania → Micutzu on E's card. Over-budget Risk on C's card |
| T3 | 0:35 | 3, 4 | Driver turns off External Talents, then follows step 4. | E is filtered out. After approval, BRomania is first and exactly one Talent is hidden for unavailability |
| T4 | 0:10 | – | Speaker, one sentence: the AI understands and proposes, the Engine ranks and explains every point, a person approves every change. | Ask screen |

Short version, for a juror in a hurry (about 45 seconds): T0 in one
sentence, T1, T2.

If the juror stays: step 5 if `groups` is built, then the answers in "If a
juror asks". A feature that is not built yet is named as not built.

If the Edit screen is not working at 18:30, the table version is T0, T1,
T2, step 5 if built, T4.

The table version passes when:

1. Every "Screen must show" cell is true, in order, with no page reload and
   no developer intervention.
2. The producer completes it alone, speaking and driving.
3. After "Between jurors" in `05-ops/risks.md`, the next run shows the
   same results.
