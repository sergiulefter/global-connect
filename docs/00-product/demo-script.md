# Demo script

Status: FINAL. This is the target of the build. A feature that is not used
here is lower priority than every feature that is.

Length: 4 minutes. Driver: the non-technical team member. Speaker: the team
lead. Demo date: 13 December 2026, so "next month" is January 2027.

## Cast

The cast comes from the real Dataset in `data/seed/`: it is the Engine's
own ranking for the step 1 Query, not a choice. The letters are used in
the rest of this file.

| Letter | Is | In the Dataset |
|--------|----|----------------|
| S | The Anchor of steps 1 to 4. An active video series with a host, Open Role guest, needed Skills, Audience Segments, Platform youtube and a Budget | A fost o Glumă cu Bordea și Micutzu (`prj_a_fost_o_gluma`) |
| H | A host of S, listed on the series itself. S has two hosts | Micutzu (`tal_micutzu`); the other host is Cătălin Bordea (`tal_catalin_bordea`) |
| B | Best guest for S. Not External. Never on a Project with either host | George Tănase (`tal_george_tanase`) |
| C | Next best guest for S. Not External | Costi Max (`tal_costi_max`) |
| E | A good guest for S who is External | Codin Maticiuc (`tal_codin_maticiuc`) |
| P | A Talent who worked with H and with B, on separate Projects | Selly (`tal_selly`): with B on "IONUT RUSU vs. GEORGE TANASE", with H on "MICUTZU vs. ADRIAN NICOLAE" (both episodes of Testul Poligraf) |
| X | A Brand for which one otherwise fitting Talent holds a competitor's Exclusivity (used only if a juror asks) | Brizzo Fizz (`brd_brizzo_fizz`); Killa Fonic holds the Exclusivity of its competitor Kolvano |

If the producer changes a public fact, a Genre, an Audience Segment or a
Skill of a Talent in the top 10, run the step 1 Query again: B is only 1
point above C.

## What the Dataset must contain for this script

Never invent a public fact (who worked with whom, on which Project, in
which Division) to meet this list. Fields that are not public (Fees,
Budgets, unavailability) may be set with Demonstration Values. If no cast
meets the list with true public facts, the team changes this script.

1. B shares no Project with either host of S, and B and H each have a
   Project with P.
2. B has at least one Audience Segment that S does not have.
3. With the step 1 Query, B is ranked first, C second, and E is in the
   top 5.
4. B, C and E can all play the Role guest. When S does not have Returning
   Guests, none of them was on an episode of S.
5. At the start, no Talent who can play guest is unavailable in January
   2027, so step 4 shows exactly "1 person not shown".
6. B's Fee is larger than S's Budget (this produces a Risk).
7. One Talent in the top 5 other than B has no Fee (this produces an
   Unknown on that card).
8. With the step 5 Query, at least 5 groups are returned and the first one
   has three Talents from three Divisions.

## Steps

| # | Time | Driver does | Screen must show |
|---|------|-------------|------------------|
| 0 | 0:15 | Nothing. Speaker states the problem. | The Composer focused, no results yet; the Disc shows only the catalogue. AI Switch on, Romanian. |
| 1 | 0:35 | Clicks the Composer (it opens) and types: "Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?" | Filter Chips: Anchor = S, people, period = 1–31 January 2027, role = guest. Ranked cards, one person each, B first, each with "Fits: guest"; E carries the External mark. No paragraph of text. |
| 2 | 0:40 | Opens the B card. | Score, eight Reasons, Connection Path "B → P → H", new audience, Persona, the Risk "over budget", Pitch labelled AI-generated. |
| 3 | 0:20 | Closes the panel. Turns off "include external" by hand. | E disappears at once. No AI call. |
| 4 | 0:50 | Opens the Edit screen. Types in the Edit Box: "George Tănase nu este disponibil în următoarele două luni." Approves the Proposal. Returns to the Ask screen. | First: a pending Proposal with before, after, Source, reason. After approval and return: B is gone, C is first, and the line "1 person not shown: unavailable". |
| 5 | 0:35 | Types: "Găsește trei oameni din divizii diferite, care n-au mai lucrat împreună, pentru un serial video." | Chips: groups, size 3, different Divisions, never worked together, video series. Cards now show groups of three. |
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
4. `npm run db:reset` returns the app to the state before step 1.

## If a juror asks

- "Can it start from a brand?" Type: "Pe cine putem propune pentru o
  campanie Brizzo Fizz?" The line "1 person not shown: exclusivity" appears.
- "Can it start from a person?" Open B's page and press "Find people for
  this".
