# Product

Status: FINAL. Only the team lead changes this file.

## 1. What it is

Global Connect is a web app that helps the marketing team of an
entertainment group find collaboration opportunities across its people,
projects and brands.

The user types a question in plain language or sets filters by hand. The
question can start from anything: a person, a project, a brand, a genre or
an audience. The deterministic Engine returns factual Talent cards, documented Projects and relationships, or ranked
Opportunity Cards. Each card explains itself. Outside approved Dataset
imports, data changes only through Proposals that a human approves.

## 2. Users

There is one view and no login. Everyone who opens the app is a member of
the marketing team and can do everything.

Not built, mentioned in the pitch only: a separate view for artists, in
which Fees and Exclusivity are hidden.

## 3. Core loop

1. Approved data is loaded as Active Data.
2. The user asks a question or sets filters. Both produce one Query.
3. The Engine uses the Query and Active Data to return factual evidence or ranked Opportunities.
4. On the Edit screen the user describes a change. It becomes a pending
   Proposal.
5. Active Data and results do not change while the Proposal is pending.
6. A person approves the Proposal.
7. Active Data changes and results are recalculated.

## 4. Features in scope

**F1 Ask.** The user types a question in the Composer, in Romanian or
English.
Done means: one sentence above the answer says what was understood, Filter
Chips show what the sentence leaves out, results are shown as cards,
no paragraph of AI text is shown in place of results, and if the AI fails
or returns an invalid Query the user sees a message and the filters still
work.

**F2 Filters.** Every field of the Query can be set by hand. Common filters
are always visible; the rest are behind "Filters".
Done means: a filter set by the AI is visible in the sentence, as a Filter
Chip or behind "Applied filters ({n})", even if it is one of the hidden filters; changing any filter recalculates results without
calling the AI.

**F3 Start from anything.** The Anchor of a Query can be a Talent, a
Project, a Brand, a Genre or an Audience Segment.
Done means: each Anchor type that has records returns ranked results, both
from a typed question and from the Anchor filter. A type without records
(Brands, for now) is not offered.

**F3a History.** Search without an Anchor, combine positive and negative criteria, count documented Projects in a period, and inspect supporting credits. Factual answers list all qualifying Talents in pages, without a score or Pitch. Pause on unverifiable criteria. Ranked groups can require different Talents for different Roles.
Done means the same Query can be expressed in both languages and by hand.

**F4 Ranked results.** A ranked list of up to 10 Opportunity Cards, highest
Opportunity Score first. A card is one Talent (Result Type `people`) or a
group of 2 or 3 Talents (Result Type `groups`), or an Open Project for one to three named Talents together (Result Type `projects`).
Done means: each card shows the Talents, their Divisions, the External
mark where it applies, the Roles they fit when the Anchor has Open Roles,
one or two sentences that name a real Project, and the first Risk
(`02-ui/screens/ask.md`). The score is only in the card detail.

**F5 Card detail.** Done means: the panel shows the score, all Reasons, the
Connection Path, audience expansion, Persona, Risks, Unknowns and, when the
AI Switch is on, the Pitch labelled as AI-generated.

**F6 Pages.** One page per Talent, per Project and per Brand.
Done means: each page lists its facts and its links to other Talents,
Projects and Brands as plain lists; every name is a link; each item shows
its Source and last update date; a button starts a search with this page
as the Anchor. No graph drawing.

**F7 Propose a change.** AI Switch on: on the Edit screen the user types or
pastes text into the Edit Box and the AI returns one or more Proposals. AI
Switch off: the user fills a form on a Talent page.
Done means: the Proposal is stored as pending and Active Data is unchanged.

**F8 Approve.** The Edit screen lists pending Proposals, each showing the
value before, the value after, the Source and the reason.
Done means: the user can approve, reject, or edit then approve; approval
changes Active Data and records when it was decided; decided Proposals
remain visible in a History tab.

**F9 AI Switch.** Done means: with the switch off, the Composer, the Edit
Box and the Pitch are hidden, no request is sent to any model, and F2, F3,
F4, F5, F6, F7 (form) and F8 work.

**F10 Languages.** Interface in Romanian and English.
Done means: no interface text is written inside components; all of it comes
from translation files; a language selector switches everything.

## 5. AI jobs

There are exactly three. No other AI feature is built.

| Job       | Input                | Output                                 |
|-----------|----------------------|----------------------------------------|
| Interpret | The user's question  | One Query                              |
| Extract   | Typed or pasted text | Zero or more Proposals                 |
| Pitch     | One Opportunity      | Title, short pitch |

The AI never writes to Active Data. The AI never chooses a Talent and never
calculates or changes an Opportunity Score. The model is not given tools to
call.

## 6. Principles

1. AI proposes, humans approve.
2. The product works with the AI Switch off.
3. The Engine is deterministic: same Query, same Active Data and same date
   give the same results.
4. The model is reached through one configurable endpoint. Switching between
   the local model and a hosted model is a settings change, not a code change.
5. The Globe shows the catalogue
   and its Project links before a Query. Ranked Opportunities connect to
   the Query above the Globe.
   Connection Paths are also given in words (`02-ui/disc.md`).
6. The interface is a dark studio console: premium, but every effect
   carries information. See `02-ui/design-system.md`.
7. Talents and Projects are real and come only from public information.
   There are no Brands until real ones are approved. The Globe may use permitted public Talent
   portraits from local assets for the demo. No other images, voices or music. A value that is not
   public (for example a Fee) is empty, and the answer says when a
   question needed it. Open Role counts are estimates, labelled so.
8. The answer to a question is cards. The only AI-written text on screen is
   the Pitch.
9. Everything in the data is linked to something, and only Projects make a
   strong link between two Talents. See `01-architecture/data-model.md`,
   "Graph rules".

## 7. Stretch (only after section 9 passes)

**S1 Method demo.** Hide some past Projects, run the Engine, show whether it
would have recommended them. Labelled on screen as a method demo; the
data mixes public facts and Demonstration Values.

## 8. Out of scope

Mobile app, login and accounts, user roles and a separate artist view,
free-form graph views, a full 3D scene, scraping inside the app, the group's private data,
feedback and rating of
Opportunities, translation step before the model, a light theme, any AI job
not listed in section 5, tool calling by the model, a free chat about the
results (a follow-up only refines the search on screen or revises the
Pitch of a card, `ai.md`), Proposals about Exclusivity, Skills,
Genres or Audience Segments.

## 9. The product is done when

1. `demo-script.md` runs from start to finish twice in a row using the
   local model.
2. It runs once using the hosted model, changing settings only.
3. Its steps 3 and 6 run with the AI Switch off.
4. It runs in Romanian and in English.
5. It is usable on a laptop screen and on a phone screen.

## 10. Constraints

- 12 build hours, two developers, all code written during the event.
- A non-technical person must complete the demo without help.

## Ask outside the supported scope

When the requested answer cannot be expressed as a search, explain the
limit and, where there is one, offer a search that works. This includes
price lookups, popularity rankings, campaign plans and general conversation.
A casting budget remains supported, and so does a request for people for a
campaign that names a brand, an audience or a platform. Without any of them
the app asks for one.
Done means no search is run, including when a previous search is on screen.

## New Project for a Talent

Ask for a Project Idea with one to three named Talents. With one name
the Engine proposes partners. With two or three keep exactly that group,
show compatibility without a rank and give each Talent a distinct part.
An explicit format takes priority over automatic selection. Pitch supplies the creative concept on the selected card.
Done means the format and group work in Manual Mode too, only Pitch
requires the model after Interpret, and no Project is created.
