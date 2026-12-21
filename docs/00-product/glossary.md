# Glossary

Status: FINAL. One name per concept. Use these names in docs, in the
interface (translated) and in code identifiers (English). Do not invent
synonyms. Allowed values for typed fields are in
`01-architecture/data-model.md`.

## Data

| Term             | Meaning                                                    |
|------------------|------------------------------------------------------------|
| Talent           | A person the group works with or could work with. Has a    |
|                  | type. Shown in the interface as "Person" / "People".       |
| External Talent  | A Talent who is not signed to the group. Marked on cards.  |
| Division         | A business unit of the group. Every Talent belongs to one; |
|                  | External Talents belong to the Division "Colaboratori      |
|                  | externi" (`div_externi`).                                  |
| Project          | A past, current or proposed work involving Talents: a song,|
|                  | a series, an episode, a festival, a campaign.              |
| Parent Project   | The Project another Project belongs to: the series of an   |
|                  | episode, the festival of an edition.                       |
| Open Project | An active or proposed Project that has not ended. An Open Role is optional. |
| Returning Guests | Whether a series may invite a Talent who was already on    |
|                  | one of its episodes. When it may not, its past guests are  |
|                  | never suggested for it.                                    |
| Brand            | A commercial partner.                                      |
| Brand Category   | The market a Brand is in. Brands in one category compete.  |
| Genre            | A style label attached to a Talent or a Project.           |
| Audience Segment | A named group of audience with an age band, a geography    |
|                  | and an interest. Attached to Talents, Projects and Brands. |
| Skill            | Something a Talent can do and a Project may need.          |
| Role             | A position on a Project (host, guest, lead...). One list   |
|                  | serves: what a Talent can play, what a Project needs, what |
|                  | a Talent did on a Project.                                 |
| Open Role        | A Role a Project needs, with a count.                      |
| Platform         | Where a Talent's audience is, or where a Project is        |
|                  | published.                                                 |
| Persona          | Three descriptive fields of a Talent: Energy Level, Energy |
|                  | Type, Communication Style. Shown and filterable. Never     |
|                  | part of the score.                                         |
| Reach            | The size of a Talent's total audience, as one number.      |
| Trend            | Whether a Talent's Reach is rising, stable or falling.     |
| Fee              | A Talent's typical price for one Project, as one number.   |
| Budget           | The money available for a Project, as one number.          |
| Exclusivity      | A period in which a Talent may not work with Brands that   |
|                  | compete with a named Brand.                                |
| Connection       | A link between two Talents through a shared direct credit (data-model.md).       |
| Restriction      | A confirmed rule that two Talents must not be combined.    |
| Availability     | The periods in which a Talent cannot work.                 |
| Source           | Where a piece of information came from.                    |
| Dataset          | The starting data: public facts about real Talents and     |
|                  | Projects. No Brands until real ones are approved.          |
| Demonstration Value | An invented value for a field that is not public.    |
|                  | The Dataset no longer contains any.                        |
| Active Data      | The approved data. The only data the Engine reads.         |
| Data Version     | A counter that grows by 1 at every approval.               |

## Changes

| Term      | Meaning                                                          |
|-----------|------------------------------------------------------------------|
| Proposal  | A suggested add, edit or removal. Holds the value before, the    |
|           | value after, the Source and the reason. Is pending, approved or  |
|           | rejected.                                                        |
| History   | The list of approved and rejected Proposals.                     |
| Edit Box  | The text field on the Edit screen where a change is described in |
|           | plain language.                                                  |

## Asking

| Term         | Meaning                                                       |
|--------------|---------------------------------------------------------------|
| Composer     | The text field on the Ask screen where a question is typed.   |
|              | It opens up when focused.                                     |
| Query        | The one structured object that describes a search. Produced   |
|              | by Interpret or by the filters. Defined in `query-spec.md`.   |
| Filter       | One field of the Query.                                       |
| Filter Chip  | The visible, editable form of a Filter that has a value.      |
| Anchor       | The thing a Query starts from: a Talent, a Project, a Brand,  |
|              | a Genre or an Audience Segment. A Query may have none.        |
| Result Type  | What one Opportunity is: `people` (one Talent), `groups` (2 or 3), |
|              | `projects` (one Open Project) or `ideas` (a Project Idea). |
| Target       | What a Talent is compared with when scoring. Built by the     |
|              | Engine from the Anchor.                                       |

## Results

| Term              | Meaning                                                  |
|-------------------|----------------------------------------------------------|
| Engine            | The deterministic code that turns a Query and Active     |
|                   | Data into ranked Opportunities. Contains no AI.          |
| Opportunity       | One proposed answer: one Talent for the Anchor, or a     |
|                   | group of 2 or 3 Talents, or a Project for one to three named Talents.           |
| Opportunity Score | A whole number from 0 to 100. It expresses calculated    |
|                   | compatibility, not a probability of success.             |
| Reason            | One explainable part of the score.                       |
| Connection Path   | How two Talents are linked through Projects, in words.   |
| Risk              | A known fact that may harm the Opportunity.              |
| Unknown           | Information the Engine needed and did not have.          |
| Opportunity Card  | The visual form of one Opportunity.                      |
| Globe             | Spherical catalogue view on Ask and Edit. See           |
|                   | `02-ui/disc.md` for catalogue and rank positions.         |
| Pitch             | The AI-written title and short pitch.                    |

## AI

| Term           | Meaning                                                     |
|----------------|-------------------------------------------------------------|
| Interpret      | AI job: question to Query.                                  |
| Extract        | AI job: text to Proposals.                                  |
| Pitch          | AI job: Opportunity to Pitch.                               |
| AI Switch      | The on/off control for all AI. Off is called Manual Mode.   |
| Model Provider | Where the model runs: `local` or `hosted`.                  |

## Removed terms

Do not use: Ask Bar, Ask mode, Update mode, Marketing Manager (as a role),
Artist (as a role), Role Selector, Artist view. There is one view and no
user roles. "Role" now means only a position on a Project.

## Search scope

**Out of scope** (`out_of_scope`) is an Interpret warning for a request the
product cannot answer. Its **Scope Reason** says why. A requirement about
people or their history that the data cannot check is an unverified
criterion: it pauses the search.

**Not Applied** (`notApplied`) are exact words of the question that no
Filter can express: a theme, a season, a tone, the second half of a double
request. The search runs and the Interface names them.

**Nearest Query** (`nearest`) is a valid Query the server offers with an
`out_of_scope` warning. The Interface shows it as a button.

**Project Idea** is a proposed format and group including one to three named Talents.
Its Pitch describes a new concept. It is never a Project record or a Proposal.
