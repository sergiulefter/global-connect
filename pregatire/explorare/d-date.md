# D. Date: valori inventate, diferențe seed/Neon, acoperire, calitate, Divizii, Reach

Agent D, 18 dec. 2026, `main` la `f772257`. Date citite read-only din Neon (v8) și din `data/seed/`.
Scripturi: `pregatire/explorare/tools/d-*.ts`.

## 2. Seed față de Neon v8 (de ce are promptul Interpret alt hash)

### D1. Conținutul e identic; hash-ul diferă doar din ordinea rândurilor
- Simptom: `compare-prompts.ts` dă hash 9b28a063eca7 (seed) față de de339ddf0617 (Neon v8), cu aceeași lungime (53.583 caractere).
- Cauză: `readStore` trece fiecare tabel prin `sorted()` (`src/server/db/snapshot.ts`, ordine de șir JavaScript după `id`/cheie), iar `loadDataset("data/seed")` păstrează ordinea din fișiere (ex. `tal_selly`, `tal_bromania`, ... în loc de `tal_adi_istrate`, ...). `interpretSystemMessage` scrie `data.talents.map(...)` în ordinea primită (`src/server/ai/interpretPrompt.ts:157`), deci lista „Talents (id | name)” apare în alt loc.
- Dovadă: `tools/d-diff.py` (rând cu rând, toate cele 23 de tabele): 0 rânduri adăugate, 0 șterse, 0 modificate, cu o singură excepție de **format**: `updatedAt` e `2026-12-12T17:36:20Z` în seed și `2026-12-12T17:36:20.000Z` în Neon (118 Talente, 5 unavailability, 4 exclusivities, 10 brands, 369 projects). `gender` e egal (83 male, 35 female, în ambele). `tools/d-prompt-order.ts`: seed-ul reordonat ca în Neon produce promptul **identic** octet cu octet cu cel din Neon (de339ddf0617). Neon: v8, 0 Proposals pending.
- Deci „seed-ul nu mai reflectă Store-ul” (brief, §4 pct. 9) e **fals în conținut**: seed-ul = Neon. Predarea (§7.1) a rulat pe seed, de aceea a văzut alt hash.
- Istoric (din cod, nu am citit tabelul `proposals`): v1 = `db:seed`; `db:import --apply` face +1 (`src/server/db/import.ts:48`), `db:gender --apply` face +1 (`src/server/db/gender.ts:46`). v8 e compatibil cu seed inițial + importuri cumulative L6 și primul lot + migrarea `gender`. Nu există nicio aprobare de Proposal care să fi schimbat date (conținut identic cu seed-ul din `main`).
- Cât de des: permanent, pentru orice rulare cu `--data seed` sau `loadDataset` direct.
- Direcția de reparare: orice script/test care compară prompturi sau încălzește modelul trebuie să citească din Neon (sau să treacă seed-ul prin același `sorted`). Un `sorted()` în `loadDataset` ar face seed-ul și Neon să dea același prompt. Contează pentru regula 17 din AGENTS.md: un prompt „cald” pe seed nu e cald pentru producție.
- Ce cod se poate șterge: nimic.
- Legătură C1–C4: nu e legat; e un risc de operare (modelul rece) pentru agentul F.

## 1. Inventarul valorilor inventate (Demonstration Values)

Metodă: `tools/d-demo-values.py` (inventar din Neon v8), `tools/d-variants.py` + `tools/d-failures.py` (golesc valorile într-o **copie** a repo-ului din `git archive HEAD`, în afara repo-ului, și rulez `vitest` pe ea: baza are 1484/1484 teste, 46 s), `tools/d-effect.ts` (aceleași Query-uri pe Neon și pe date fără valorile demo, doar în memorie).

### Tabelul inventarului

| Categorie | Rânduri | Unde | Cum e marcat | Alte surse „nemarcate” |
|---|---|---|---|---|
| Fees | 36 din 118 Talente (17 GTU, 13 Global Records, 6 Externi) | `talents.json` câmpul `fee` | `source` conține `; fee: Demonstration value` pe toate cele 36 (82 fără fee, fără marker) | – |
| Buget proiect | 18: 3 seriale active (A fost o Glumă 1.500, BigBro 3.000, Testul Poligraf 5.000), 10 campanii, 5 propuse | `projects.json` câmpul `budget` | seriale: `budget: Demonstration value` în `source`; campanii și propuse: `source` = „Demonstration value” întreg | – |
| Blocaje de calendar | 5 (INNA 10–20 feb 2027, Alina Eremia 20–31 mar, Irina Rimes 14–28 dec 2026, Killa Fonic 1–14 feb, Sickotoy 1–15 mar) | `unavailability.json` | `source: "Demonstration value"`; motive inventate („Turneu extern”, „Concediu”) | – |
| Exclusivități | 4 (Selly–Brizzo Fizz, Antonia–Tavira Mobil, Killa Fonic–Kolvano, Smiley–Tolvia Bank) | `exclusivities.json` | `source: "Demonstration value"` | – |
| Restricții | 0 | `restrictions.json` (`[]`) | – | corect conform `dataset-template` (nu inventăm conflicte între oameni reali) |
| Proiecte propuse 2027 | 5 (Backstage, Concert de primăvară, Film scurt de vară, Serial scurt de comedie, Videoclip pop-dance), cu 8 rânduri Open Roles, 10 `projectSkills`, bugete 6.000–40.000 | `projects.json` (`status: proposed`) + `projectRoles/Skills/Genres/Audiences` | `source: "Demonstration value"`; **0 credite** (`projectTalents`) | – |
| Branduri fictive | 10 (2 în fiecare din cele 5 categorii) + 20 `brandAudiences` | `brands.json` | `source: "Demonstration value"` | `brandAudiences` (segmentele brandului) nemarcate |
| Campanii de brand | 10 (câte una/brand), buget 20.000–35.000, **fiecare cu un Talent REAL credit `featured`**: Selly, Gheboasă, Alex Bogdan, Killa Fonic, Smiley, Erika Isac, Ionuț Rusu, INNA, Antonia, Alina Eremia | `projects.json` + `projectTalents.json` (10 rânduri) | `source: "Demonstration value"` pe proiect; creditele nu au marker separat | UI: eticheta „Campanie demonstrativă” (`history.demo`) pe credit în `FactList.tsx:35`, `ProjectFactList.tsx:32` |
| Open Roles | 11 rânduri: 3 pe seriale active (A fost o Glumă `guest`×2, BigBro Podcast `guest`×1, Testul Poligraf `guest`×2) + 8 pe cele 5 propuse | `projectRoles.json` | **fără marker** (tabela de legătură n-are `source`; `dataset-template` le descrie ca „producer's brief”) | `projectSkills` (20 rânduri: 10 pe cele 3 seriale + 10 pe cele 5 propuse) și `projectAudiences` ale lor: tot „brief al producătorului”, nemarcate |
| `returningGuests` | 5 seriale `true` (A fost o Glumă, Acasă la Măruță, Da Bravo Bobonete, Fain și Simplu, Între Showuri) | `projects.json` | nemarcat; e o decizie de casting a echipei („preferință pentru demo”, `dataset-template`) | – |

Alte lucruri editoriale, **nemarcate ca demo**, dar nu publice: Audience Segments pe Talente (323 rânduri, „clasificare editorială”), Persona (`energyLevel/energyType/communicationStyle`, 77 din 118 completate; „producătorul le definește”), `talentSkills` (492, „etichete curate”), `gender` (revizuit). Nu le-am inclus în golire (decizia din predare §5 nu le menționează), dar `dataset-template` le recunoaște ca nepublice. Notez doar că scorul stă pe ele (vezi agentul B).

### Ce depinde de ele (cod, UI, docs, teste)

**Scor.** Fee, Budget, indisponibilități, exclusivități și Open Roles nu intră în scorul 0–100 (`profiles.ts`: audience, connection, skills, roles, genre, experience, platform, home). Rezultat verificat (`tools/d-effect.ts`): pas 1 din demo (A fost o Glumă, invitat, ianuarie 2027) are **aceeași ordine și aceleași scoruri** cu și fără Fees/Budgets (Drăcea 71, BRomania 69, Mădălin Cîrje 69, Codin Maticiuc 69...). Dispar doar cipurile `over_budget` (BRomania, George Tănase) și `fee_missing` (Drăcea, Cîrje, Nicolae).

### D2. Campaniile fictive schimbă scorul și clasamentul pentru oameni reali (cel mai serios efect)
- Simptom: la „campanie” (`projectType: brand_campaign`) primii sunt exact cei 10 Talente credite pe campaniile fictive. Predarea §6: „INNA 59 la egalitate cu Selly 59”.
- Cauză: `experience.ts` (`hasExperience`) dă puncte oricui are un Project de tipul cerut; singurele `brand_campaign` din date sunt cele 10 inventate. Profilul `marketing` (auto pentru `brand_campaign`, `profiles.ts:17`) are `experience` 10.
- Dovadă (`tools/d-effect.ts`, Neon v8, 18 dec.): people + `brand_campaign`: cu campaniile top = INNA 59, Selly 59, Antonia 59, Ionuț Rusu 59, Alina Eremia 59, Killa Fonic 59; fără ele (și fără brands) toți scad la 49 și intră Carla's Dreams, Iuliana Beregoi, Irina Rimes. groups 3 + `brand_campaign`: cu demo primul e Albert NBN+Erika Isac+Killa Fonic 83; fără: Andrei Bănuță+Nicole Cherry+The Motans 77 (alt top complet).
- Dovadă a doua: `resultType: projects` (Ce proiecte merg pentru Smiley/Delia): cu demo primul loc la Smiley = „Concert de primăvară 62” (proiect propus inventat), la Delia „Concert de primăvară 65”; „Videoclip de colaborare pop-dance 56”, „Brumbo Crunch: Gustarea de familie 53” (campanie fictivă) apar în top 6. Fără demo, topul e numai din proiecte reale (BT Talks 61, Beach Please 58...). Delia are 8 rezultate în loc de 10.
- Cât de des: orice întrebare cu `projectType brand_campaign`, orice căutare de proiecte, orice Brand Anchor (are 10 Branduri fictive).
- Direcția: scoaterea campaniilor scoate semnalul `experience` din întrebările de campanie; trebuie să se decidă ce rămâne în loc (vezi agentul B și întrebarea 1 de la final). O campanie goală de date nu poate fi „rezolvată” din date: doar din ce știe modelul sau din ce adaugă Global.
- Legătură C1–C4: **confirmă C3** (clasamentul stă și pe valori demo) și întărește decizia din §5.

### Ce depinde de fiecare, concret

**Fees (36).**
- Cod: `risks.ts:overBudget` (risc `over_budget`, nu schimbă scorul); `unknowns.ts` (`fee_missing`, doar dacă există Buget); `people.ts:30` copiază `fee` în membru; `OpportunityCard.tsx:68-75` `feeLine` afișează „~ 8.000” sau „Onorariu necunoscut” pe **fiecare card** (cu 0 Fees toate cardurile ar spune „Onorariu necunoscut”: de scos linia); `pitchFacts` îi spune modelului riscul fără sumă; Extract/Edit pot propune `fee` (`proposal.ts`, `extractPrompt.ts`, `edit.example2` despre un onorariu, în `messages/*.json:520`).
- Mesaje: `risk.over_budget`, `unknown.fee_missing`, `card.fee*`, `proposal.field.fee`, `warnings.feasibility` (text despre „tarifele ... din demo”).
- Docs: `demo-script.md` (cast: C 2.500 > S 1.500, B fără fee = `fee_missing`; pas 2 și T2), `dataset-template.md` (36 Fees), `risks.md` #16, `landing.close.data`.
- Landing: `landing-snapshot.json` are `fee: null` și `fee_missing` pe toate cele 5 carduri (rulat pe v5).
- Teste care pică la golirea Fees (14, 7 fișiere): `engine/demo.test.ts` (3: pas 1 fee_missing, pas 2 over_budget pe C, pas 2 fee_missing pe B), `server/proposals/change.test.ts` (4), `proposals/summary.test.ts` (1), `ai/extract.test.ts` (2), `ai/pitch.test.ts` (1), `ai/pitchFacts.test.ts` (2), `db/seedFiles.test.ts` (1, numără 36).

**Budgets (18).**
- Cod: `target.ts:70` (bugetul Anchor-ului proiect), `risks.ts`, `unknowns.ts`, filtrul manual `FiltersPanel.tsx:329-337` (omul îl poate scrie), `query-chips.ts`, `interpretConditions.ts`, prompt Interpret („budget: a whole number”, `interpretPrompt.ts:43`, regula despre „campaign budget”). Golirea datelor nu strică filtrul: un Query cu `budget` scris de utilizator merge în continuare, deci `over_budget` rămâne posibil cu Fees introduse prin Edit.
- Teste care pică la golirea bugetelor (7, 4 fișiere): `demo.test.ts` (3), `pitch.test.ts` (1), `pitchCache.test.ts` (1), `pitchFacts.test.ts` (2).

**Blocaje de calendar (5) și exclusivități (4).**
- Cod: `candidates.ts:82-123` (ascunde Talentele: `hidden.unavailable`, `hidden.exclusivity`), `talentPage.ts`, `brandPage.ts`, `extractCalendar.ts` (Edit: „INNA este din nou disponibilă pe 15 februarie” taie blocajul `una_inna`), `proposals/*`.
- UI: `results.hiddenReason.unavailable/exclusivity` („N persoane nu sunt afișate”), `warnings.anchor_unavailable`, pagina Talentului, **Edit ecran** (demo-script pas 4 creează o indisponibilitate nouă, nu depinde de cele 5), landing (`unavailableId = tal_nicole_cherry`: povestea „dacă nu poate veni” e un Proposal simulat, nu un rând din seed).
- Efect verificat: „Anchor MIRA, perioadă feb 2027”: cu demo, 2 Talente ascunse (INNA și Killa Fonic, inventate); fără: 0 ascunse. Scorurile nu se schimbă.
- Probleme de principiu: blocajele spun lucruri inventate despre persoane reale („INNA: Turneu extern”, „Irina Rimes: Concediu”), iar exclusivitățile creează contracte inventate (Smiley–Tolvia Bank). `dataset-template` regula 8 le permite, dar regula pentru Restricții (0) e mai strictă pentru același motiv (sugerează fapte reale).
- Teste care pică (13, 8 fișiere): `demo.test.ts` (1, Brizzo Fizz ascunde Killa Fonic), `db/cumulative.test.ts` (1), `db/seedFiles.test.ts` (1), `proposals/change.test.ts` (2), `proposals/summary.test.ts` (1), `ai/extractCalendar.test.ts` (4, toate pe `una_inna`), `api/brands/[id]/brandPage.test.ts` (2), `api/talents/[id]/talentPage.test.ts` (1).

**Cele 5 proiecte propuse 2027.**
- Cod: `candidates.ts`, `projectGroups.ts`, `history.ts`, `pitchFacts/pitchReasons/pitchWords` (au ramuri `proposed`), `ProposalCard.tsx`, Open Projects (`resultType projects`, `interpretProjects`), pagina proiectului (`projectPage.ts`: Open Roles), `projectSkills`.
- Efect: apar în rezultatele „proiecte potrivite” (D2). Fără ele „proiecte” ar reda doar proiecte reale active (3 seriale + NIBIRU etc.).
- Teste (5, 5 fișiere): `ai/evaluationL6.test.ts` (369), `ai/interpretProjects.test.ts`, `db/seedFiles.test.ts` (369), `api/meta/meta.test.ts` (369), `api/projects/[id]/projectPage.test.ts` (Open Roles pe Backstage).
- Atenție: golirea lor lasă fără Open Role-uri „de ancorat” doar pe cele 3 seriale active (rămân).

**Branduri (10) + campanii (10).**
- Cod: Anchor `brand` (`target.ts`, `candidates.ts:89-95` exclusivitatea pe categorie), riscul `brand_category_conflict` (`risks.ts:43-77`, calculat din campaniile Talentului), `experience` (D2), `conditions.ts:29` (istoric `brandId`/`brand_campaign`), `interpretEvidence.ts` (NIBIRU, campanii), `FiltersPanel`/`ConditionEditor` (brand), `brandPage.ts` + ruta `/api/brands/[id]`, `meta.ts` (`chat.counts`: „{brands} branduri” în `ask`), `globe-map.ts`.
- Prompt Interpret: lista „Brands (id | name)” (`interpretPrompt.ts:159`) conține cele 10 nume; exemplele din prompt folosesc ID-uri fictive (`brd_example`, „Fizzly”), deci golirea listei **schimbă promptul** (alt hash, trebuie re-încălzit, regula 17). Regula 12 și exemplul 3 („Fizzly” brand cunoscut) rămân valabile.
- Landing: `landing-snapshot.json` conține cele 10 branduri și 5 `prj_prop_*` în `meta`; `landing.close.data` zice „Brandurile sunt fictive”.
- Docs: `demo-script.md` (cast X = Brizzo Fizz, „If a juror asks: brand”), `dataset-template.md`, `glossary`, `product.md`, `risks.md`, `README.md:57`.
- **Golirea simplă strică încărcarea Dataset-ului**: dacă ștergi brandurile și lași `brandCategories.json` (5 rânduri), `loadDataset` refuză (`"cat_soft_drinks" is used by no Brand (Graph rule 1)`), și vitest dă **55 de suite picate** (1049 din 1484 teste se mai rulează, 31 pică + toate testele din suitele care nu se încarcă). Trebuie golite și `brandCategories` (sau relaxată regula Graph 1) ca să rămână doar eșecurile reale.
- Cu `brands + campanii + brandCategories` golite: 37 de teste pică în 16 fișiere: `engine/catalogue.test.ts` (11, „Cine apare în campaniile demonstrative...” și cazurile cu campanii), `demo.test.ts` (3), `quality.test.ts` (1, Anchor brand), `ai/evaluation.test.ts` (1), `evaluationL6.test.ts` (1), `interpretChecks.test.ts` (1), `interpretConditions.test.ts` (2), `interpretFollowUp.test.ts` (2), `interpretHistory.test.ts` (2), `interpretScope.test.ts` (1), `pitchFacts.test.ts` (2), `proposals/change.test.ts` (1), `db/seedFiles.test.ts` (1), `api/opportunities/answer.test.ts` (1), `api/meta/meta.test.ts` (1), `api/projects/[id]/projectPage.test.ts` (1), `api/talents/[id]/talentPage.test.ts` (3), `api/brands/[id]/brandPage.test.ts` (2).
- Cazul NIBIRU: „Cine a făcut campanie NIBIRU?” (`missingNibiruCampaign`) e o regulă scrisă pentru absența campaniilor reale NIBIRU; `interpretHistory.test.ts` o pune la încercare cu campanii inventate (2 teste pică când le scoți).

**Open Roles (11 rânduri; 3 seriale active + 8 pe propuse).**
- Cod: `capacity.ts`, `target.ts`, `interpretSafeguards.ts:83` (`sameEpisodeLimit`: „doi invitați în același episod” se refuză cu `capacity` dacă `count` e mai mic), `pitchFacts.ts`, `projectPage.ts`; filtrul „Locuri disponibile în proiect” (`filters.simultaneous`).
- Sunt descrierea formatului (câți invitați pe episod) și nu schimbă scorul direct; schimbă însă **refuzul** și capacitatea. Testul Poligraf `guest ×2` și A fost o Glumă `guest ×2` sunt cele folosite în întrebările de casting de invitați (scenariul de demo).
- Recomandare (decizia din predare §5 e „să rămână”): le păstrez ca „brief” numai dacă sunt etichetate în UI ca „aranjament al emisiunii”; `dataset-template` zice că vin din „producer's brief”, deci nu sunt, strict, valori demo. **Întrebare pentru om:** vine într-adevăr briefului de la producător pentru cele 3 seriale sau sunt puse de noi? (vezi Întrebări)

### Rezumat: golirea tuturor valorilor (Fees, Budgets, calendar, 5 propuse, 10 branduri+campanii+categorii)
- 60 de teste pică în 25 de fișiere (din 1.484). Lista de fișiere: `api/brands/[id]/brandPage` (2), `api/meta/meta` (1), `api/opportunities/answer` (1), `api/projects/[id]/projectPage` (2), `api/talents/[id]/talentPage` (3), `engine/catalogue` (11), `engine/demo` (6), `engine/quality` (1), `ai/evaluation` (1), `ai/evaluationL6` (1), `ai/extract` (2), `ai/extractCalendar` (4), `ai/interpretChecks` (1), `ai/interpretConditions` (2), `ai/interpretFollowUp` (2), `ai/interpretHistory` (2), `ai/interpretProjects` (1), `ai/interpretScope` (1), `ai/pitch` (1), `ai/pitchCache` (1), `ai/pitchFacts` (4), `db/cumulative` (1), `db/seedFiles` (1), `proposals/change` (6), `proposals/summary` (2).
- Majoritatea sunt teste care **numără** (`seedFiles`, `meta`, `L6`: 36, 369, 10) sau care pun un **Brand/Exclusivity/Unavailability concret** în date. Scenariul `demo.test.ts` (cast B/C/E, `fee_missing`, `over_budget`, Brizzo Fizz) trebuie rescris odată cu `demo-script.md`: pas 2 din demo își pierde cipurile de risc.
- Fixture-urile `src/engine/testData.ts` au propriile lor brand/fee, deci testele unitare ale Engine-ului pe fixture-uri rămân neatinse.
- Nu am verificat `npm run typecheck`/`lint` pe copie; golirea schimbă doar JSON, deci nu ating tipuri.
- Promptul Interpret: se schimbă (listele „Brands” și proiectele din `projectLists`: campaniile și cele 5 propuse ies). Trebuie re-încălzit pe Mac (regula 17), nu e o schimbare mică.
- Cifrele din `docs` (118/369/865/36/5/4/10/5 din `dataset-template.md` și `data-model`) trebuie schimbate odată cu golirea (docs înainte de cod).

## 3. Acoperirea pentru artiștii Global

Scripturi: `tools/d-coverage.py` (credite pe Talent și tip de Project, din Neon v8), `tools/d-titles.py`. Cifrele = rânduri `projectTalents` (865 în total) grupate pe tipul proiectului. Coloane: tot = toate creditele; song, mv (music_video), ep (episode), film, ser (video_series), fest (festival), live (live_show: aici intră programele NIBIRU), camp (campanii **fictive**, nu sunt acoperire reală).

### Divizii (Talente)
| Divizie | Talente | Credite | Medie/Talent | Mediană |
|---|---|---|---|---|
| Global Records (grupul, `isExternal=false`) | 25 | 271 | 10,8 | 9 |
| Global Talent United (grupul, `isExternal=false`) | 30 | 272 | 9,1 | 5 |
| Colaboratori externi (`div_externi`, `isExternal=true`) | 63 | 322 | 5,1 | 4 |

Tipuri de Talent (118): singer 53, youtuber 21, actor 13, host 13, tiktoker 8, producer 6, director 4. Niciun Talent cu 0 credite; 26 au ≤2 credite (15 au exact 1). Din Global Records: 5 sunt producători/DJ (SICKOTOY, Marcel Botezan, Sebastian Barac, David Ciente, DOMINO), restul cântăreți; din GTU: 16 creatori/prezentatori/actori, 7 cântăreți (Alex Velea, Puya, Gheboasă, Babasha, Mario Fresh, Ruxit, Olivia Addams).

Fapte despre cum e construit setul, care contează pentru „acoperire”:
- Cele 128 de proiecte muzicale (34 song + 93 music_video + 1 propus fără credite) sunt, în mare parte, **colaborări între Talente din catalog**: 51 au 2 Talente, 24 au 3, 19 au 4–6 și doar 33 au un singur Talent. Setul nu e o discografie, e un graf de legături. Creditele `lead` sunt 180, `producer` 66, `featured` 26, `director` 22.
- Deci „Pe ce piese apare Delia?” răspunde corect pentru **ce e în catalog**, dar nu pentru ce a scos Delia.

### Top 30 după credite (Neon v8)
| Talent | Div | Reach | Tip | tot | song | mv | ep | film | ser | fest | live | camp |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Selly | GTU | 3.950.000 | youtuber | 56 | 0 | 1 | 41 | 5 | 4 | 0 | 4 | 1 |
| Micutzu | GTU | 497.000 | host | 31 | 0 | 0 | 19 | 5 | 6 | 0 | 1 | 0 |
| Alex Cotoi (SICKOTOY) | GR | 131.000 | producer | 23 | 4 | 19 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cătălin Bordea | GTU | 213.000 | host | 22 | 0 | 0 | 15 | 1 | 3 | 0 | 3 | 0 |
| Drăcea | GTU | 120.000 | host | 22 | 1 | 0 | 15 | 3 | 1 | 0 | 2 | 0 |
| The Motans | GR | 613.000 | singer | 22 | 2 | 9 | 0 | 0 | 0 | 1 | 10 | 0 |
| Alex Velea | GTU | 373.000 | singer | 21 | 1 | 4 | 4 | 1 | 2 | 0 | 9 | 0 |
| Smiley | EXT | 1.110.000 | singer | 20 | 0 | 3 | 3 | 2 | 1 | 1 | 9 | 1 |
| Alina Eremia | GR | 510.000 | singer | 19 | 1 | 6 | 0 | 0 | 0 | 1 | 10 | 1 |
| INNA | GR | 8.410.000 | singer | 19 | 1 | 8 | 0 | 0 | 0 | 2 | 7 | 1 |
| BRomania | GTU | 873.000 | director | 17 | 0 | 0 | 6 | 8 | 3 | 0 | 0 | 0 |
| Albert NBN | EXT | 651.000 | singer | 16 | 2 | 1 | 4 | 1 | 0 | 0 | 8 | 0 |
| Antonia | GR | 900.000 | singer | 16 | 1 | 4 | 2 | 1 | 0 | 1 | 6 | 1 |
| Bogdan Păun | EXT | 2.180 | director | 16 | 0 | 16 | 0 | 0 | 0 | 0 | 0 | 0 |
| rareș | GR | 201.000 | singer | 16 | 1 | 5 | 0 | 1 | 0 | 0 | 9 | 0 |
| Adrian Elicopter | EXT | 80.000 | tiktoker | 15 | 0 | 0 | 11 | 2 | 2 | 0 | 0 | 0 |
| Marcel Botezan | GR | 30.400 | producer | 15 | 4 | 11 | 0 | 0 | 0 | 0 | 0 | 0 |
| Sebastian Barac | GR | 30.400 | producer | 15 | 4 | 11 | 0 | 0 | 0 | 0 | 0 | 0 |
| George Tănase | GTU | 836.000 | youtuber | 14 | 0 | 0 | 9 | 2 | 2 | 0 | 1 | 0 |
| Irina Rimes | GR | 930.000 | singer | 13 | 1 | 5 | 2 | 0 | 0 | 1 | 4 | 0 |
| Ionuț Rusu | GTU | 840.000 | youtuber | 12 | 0 | 0 | 7 | 1 | 3 | 0 | 0 | 1 |
| Andrei Bănuță | GR | 245.000 | singer | 11 | 1 | 3 | 1 | 0 | 0 | 0 | 6 | 0 |
| Holy Molly | GR | 143.000 | singer | 11 | 3 | 2 | 0 | 0 | 0 | 0 | 6 | 0 |
| Connect-R | EXT | 666.000 | singer | 10 | 0 | 2 | 3 | 0 | 1 | 0 | 4 | 0 |
| Costi Max | GTU | 215.000 | youtuber | 10 | 1 | 0 | 4 | 4 | 1 | 0 | 0 | 0 |
| Delia | EXT | 729.000 | singer | 10 | 0 | 5 | 0 | 0 | 0 | 0 | 5 | 0 |
| Killa Fonic | GR | 398.000 | singer | 10 | 0 | 4 | 0 | 0 | 0 | 2 | 3 | 1 |
| Carla's Dreams | GR | 1.910.000 | singer | 9 | 0 | 4 | 0 | 0 | 0 | 0 | 5 | 0 |
| EMAA | GR | 95.000 | singer | 9 | 3 | 1 | 0 | 0 | 0 | 0 | 5 | 0 |
| Erika Isac | GR | 184.000 | singer | 9 | 2 | 2 | 1 | 1 | 0 | 0 | 2 | 1 |

(Creditele „live” = apariții în programe NIBIRU/Beach Please: lineup comun, nu colaborare directă, conform `data-model` regula 4.)

### Numele mari din muzică
| Talent | Div | Reach | Credite muzicale (song+mv) | tot | Observație |
|---|---|---|---|---|---|
| INNA | GR | 8,41 M | 9 (1+8) | 19 | Wikipedia en: 49–65 single-uri (inclusiv featuring), 9–11 albume de studio (variază între mirror-uri). Catalogul are ~15% |
| Delia | EXT | 729 K | 5 (0+5) | 10 | albume de studio: 5–6 (depinde de sursă) + albumele N&D; single-uri cunoscute lipsă (ex. „Ne vedem noi” cu Smiley, „Acadele”, „Cum ne noi” cu Carla's Dreams). Delia nu e în divizia grupului |
| Alex Velea | GTU | 373 K | 5 (1+4) | 21 | 21 de credite, majoritatea apariții (episoade, live) |
| Smiley | EXT | 1,11 M | 3 (0+3) | 20 | lipsesc piese solo și colaborări mari; 9 apariții live |
| Connect-R | EXT | 666 K | 2 (0+2) | 10 | |
| Antonia | GR | 900 K | 5 (1+4) | 16 | |
| Andra | EXT | 2,15 M | 3 (0+3) | 4 | **atenție:** există și „Andra Gogan” (youtuber, 6,45 M, alt Talent, vezi D5) |
| MIRA | EXT | 763 K | 4 (0+4) | 5 | 3 videoclipuri cu alții (BVCOVIA, Mario Fresh, rareș) + „Medicamentul” solo; „Mentorii” film |
| The Motans | GR | 613 K | 11 (2+9) | 22 | cel mai bine acoperit în muzică |
| Nicole Cherry | GR | 306 K | 3 (0+3) | 4 | |
| Carla's Dreams | GR | 1,91 M | 4 (0+4) | 9 | doar videoclipuri; fără piese |
| Puya | GTU | 475 K | 1 (0+1) | 9 | |
| Killa Fonic | GR | 398 K | 4 (0+4) | 10 | |
| Irina Rimes | GR | 930 K | 6 (1+5) | 13 | |
| Alina Eremia | GR | 510 K | 7 (1+6) | 19 | |
| Lidia Buble, Vescan | – | – | – | – | **nu sunt în date** (căutate după nume) |

Surse web (doar ordin de mărime, nimic adus în repo): [Inna discography](https://en.wikipedia.org/wiki/Inna_discography) (49 vs 65 single-uri în versiuni diferite ale paginii, 9–11 albume), [Delia Matache](https://en.wikipedia.org/wiki/Delia_Matache) („six studio albums” solo + 4 cu N&D; sursele nu concordă, nu am găsit un total fiabil de melodii).

### D3. Acoperirea muzicală e ~10–20% din discografie pentru artiștii cei mai probabili la o demonstrație
- Simptom: „Pe ce piese apare Delia?” întoarce 5; INNA 9; Smiley 3; Connect-R 2. Cineva de la Global Records vede imediat că lipsesc piese cunoscute.
- Cauză: catalogul a fost construit ca graf de colaborări documentate (un credit intră dacă leagă Talente din catalog sau dintr-un episod/program), nu ca discografie (`dataset-template`: „Loturi de catalog doar pentru acoperire generală” sunt explicit în afara scopului acum, predare §10).
- Dovadă: `tools/d-coverage.py`; 51+24+19 din 128 proiecte muzicale au ≥2 Talente; listele per artist din `tools/d-coverage.py`.
- Cât de des: la fiecare întrebare factuală despre un artist muzical („pe ce piese apare X”, „cu cine a colaborat X”).
- Direcția de reparare: (a) completare țintită pentru 5–8 artiști (lista de mai jos), (b) până atunci, răspunsul factual să spună clar „în catalog: N credite documentate” și să nu sune ca o discografie completă (decizie de UI/limbaj, agentul E). Vezi și decizia din predare §10 (nu loturi pentru acoperire generală): completarea țintită e o excepție de cerut omului.
- Cod de șters: niciun.
- Legătură C1–C4: nou (date).

### Lista prioritizată de completare înainte de demo (estimări ale mele, nu măsurate)
Efort = verificare manuală a fiecărui credit față de sursă publică (regula 7 din `dataset-template`), în ore-om; presupun 2–4 credite/oră pe artist cu surse YouTube/Wikipedia, plus legarea Talentelor existente.
| Prio | Artist | Acum (song+mv) | Țintă pentru demo | Efort estimat | De ce |
|---|---|---|---|---|---|
| 1 | INNA | 9 | ~25 (single-urile majore + colaborări cu Talente din catalog) | 4–6 h | cel mai mare reach (8,4 M), prima care vine în minte la Global Records |
| 1 | Delia | 5 | ~15 (piesele cu Smiley, Carla's Dreams, The Motans, Speak etc.) | 3–4 h | apare și la iUmor, deci în ambele lumi |
| 1 | Smiley | 3 | ~15 | 3–4 h | apare în aproape orice scenariu (Testul Poligraf, Delia, Andra) |
| 1 | Alex Velea | 5 | ~12 | 2–3 h | idem |
| 1 | Connect-R | 2 | ~8 | 1–2 h | în întrebarea-exemplu (Smiley și Connect-R) |
| 2 | The Motans | 11 | ~16 | 1–2 h | deja cel mai bun; verifică „Rămâi”, „Weekend”, „Tare” |
| 2 | Antonia | 5 | ~12 | 2 h | Global Records, are și exclusivitate demo |
| 2 | Carla's Dreams | 4 | ~12 | 2 h | 1,9 M reach, doar videoclipuri acum |
| 2 | MIRA | 4 | ~8 | 1 h | exemplul „featuring pentru MIRA” |
| 2 | Andra | 3 | ~8 | 1 h | cuplată cu Smiley/Connect-R |
| 3 | Nicole Cherry, Killa Fonic, Irina Rimes, Alina Eremia, Puya | 1–7 | +3–5 fiecare | 4–6 h total | apar des în rezultate |
Total estimat: ~25–35 ore-om pentru lista 1+2, de ~2 ori mai puțin dacă se limitează la prio 1. Cere omului: cine verifică (producătorul muzical, `dataset-template` regula 7) și dacă completarea țintită e permisă față de „fără loturi doar pentru acoperire generală” (predare §10).

## 4. Calitatea titlurilor și a tipurilor

Script: `tools/d-titles.py`. Titlul proiectului se afișează neschimbat pe card, în liste factuale și în detalii (nu există un „titlu de afișare” separat în schemă).

### D4. 54 din 97 de episoade și 23 din 94 de videoclipuri au titluri brute de YouTube, în trei formate amestecate
- Simptom: lista „Cine a fost invitat la Testul Poligraf” arată „SMILEY vs. ALEX VELEA vs. CONNECT-R: TESTUL POLIGRAF (Detectorul de Minciuni)” lângă „Testul Poligraf · Albert NBN, Badd G”.
- Cauză: catalogul a fost completat pe loturi cu convenții diferite: formatul curat „Seria · Invitați” (43 de episoade, 71 de videoclipuri „Artist x Artist · Titlu”) și titlul copiat din YouTube (restul).
- Dovadă (numărători din Neon v8):
  - Testul Poligraf: 34 de episoade, **29 brute** (21 încep cu nume ALL CAPS, 24 conțin „(Detectorul de Minciuni)”; în tot setul 29 de episoade au „vs.” în titlu) și 5 curate. Exemple: „ALEX VELEA vs. ANTONIA: TESTUL POLIGRAF (Detectorul de Minciuni)”, „CODIN MATICIUC vs. ANGHEL DAMIAN: DETECTORUL DE MINCIUNI (test POLIGRAF)”, „TESTUL POLIGRAF BEST OF: CEI MAI BUNI PRIETENI (Bogdan IBM, Gheboasa, BDLP, Speak, AlbertNBN)” (>90 caractere).
  - Alte serii, brute: „A fost o Glumă cu Micutzu și Bordea I Ep. 68 | Alex Velea și povestea albumului „13”” (cu „I” în loc de „|”), „"Pușcărie" cu Costi Max | BigBro Podcast (S1Ep2)”, „DA BRAVO! Podcast #20 cu Andi Moisescu” (8 episoade), „Acasă la Măruță #2 · Dorian Popa” (21 de titluri cu `#`), „Am Jucat GeoGuessr in Romania cu xSlayder!” (fără diacritice), „Testez patiserii din București cu Drăcea”.
  - Videoclipuri brute (23): „Alex Velea x Connect-R x Smiley - Combinatia | Official Video”, „GHEBOASA - Da-ne De Ale Tale | Official Video”, „SICKOTOY x Minelli - I Did | Official Music Video”, „Delia x Erika Isac - Ratat | Official Music Video”, „Upside Down - Andra Gogan | Official Music Video”, „FUCCY” (un singur cuvânt). 12 conțin „Official Video/Music Video”.
  - ~29 de titluri ALL CAPS parțial (19 episoade; „NIBIRU · GALAXIA 2026” e intenționat). Emoji: 0. Titluri duplicate exacte sau după normalizare: 0.
- Cât de des: orice listă factuală cu episoade Testul Poligraf (cea mai solidă parte a produsului, predare §9), orice listă de piese.
- Direcția de reparare: o regulă de normalizare a titlului în `data/seed` (nu în cod), de ex. „Serie · Invitat A, Invitat B” pentru episoade, „Artist x Artist · Titlu” pentru videoclipuri; sau un câmp de afișare. Schimbarea titlurilor atinge testele care citesc titluri (de ex. `FactList.test.ts`, `interpretProjectFacts.test.ts`, `catalogue.cases.json`; nu le-am rulat cu titluri schimbate).
- Ce cod se poate șterge: nimic direct.
- Legătură C1–C4: C4 (zgomot) pe partea de date.

### D5. Tipuri de Talent: un singur tip pe persoană, iar BRomania e „Regizor”
- Simptom: cardul BRomania afișează „Regizor” (`enum.talentType.director`). La „serie de comedie pe YouTube” apare „BRomania (Regizor)” printre persoane de clasat.
- Cauză: `talents.type` e o singură valoare (model V1; schema V2 cu mai multe roluri e în afara scopului, predare §10). BRomania are bio „regizor, actor, producător și vlogger”, reach 873 K dintr-un canal propriu, host la BigBro Podcast; credite: 4 filme `lead`, 3 episoade `host`, 3 `guest`, 2 filme `director`. Roluri jucabile în `talentRoles`: director, guest, host, lead, producer. Tipul nu intră în scor; apare doar ca etichetă (`people.ts:21`) și filtru (`candidates.ts:55`, `conditions.ts:116`).
- Alte tipuri discutabile (verificate cu rolurile credite):
  - `director` ca tip pentru Bogdan Păun, David Mogan, Khaled Mokhtar: regizori de videoclipuri fără persoană publică (reach 2.180 / – / –), sunt „Regizor” corect, dar apar în rezultate de persoane alături de artiști (Bogdan Păun are 16 credite, toate `director` pe videoclipuri).
  - `host` pentru Speak (2 credite muzicale `featured`, 1 `lead` video; reach 554 K), Andi Moisescu, Vio, Teo; `host` pentru Drăcea (22 credite, 15 ca invitat, 3 filme `lead`).
  - `actor` pentru Mihai Bobonete (8 episoade ca `host`, reach 636 K), Pavel Bartoș, Nelu Cortea; `producer` pentru Marcel Botezan și Sebastian Barac = 2 Talente pe același canal @granerror (reach 30.400 la fiecare, aceeași valoare, **canal comun**: duo Gran Error împărțit în 2 persoane).
  - `tiktoker` cu Reach luat de pe un canal **YouTube** (Delia Degan, Adrian Elicopter, Cezara Cristescu, Daviiidenko, Anamaria Trotea, Liviu Boca): reach-ul nu e audiența de pe TikTok.
  - 8 Talente non-`singer` au credit `lead`/`featured` pe o piesă (Andra Gogan, Costi Max, David Ciente, Drăcea, Iuliana Beregoi, Selly, Speak, Zbir): normal, dar tipul nu le prinde.
- Direcția: decizie de produs (nu de date): ori tipul rămâne o etichetă „principală” și se corectează 3–4 cazuri (BRomania → host/youtuber; de verificat cu omul), ori se ascunde eticheta pe card când nu ajută. Nu am modificat nimic.
- Legătură C1–C4: C4 (etichetă) + datele.

### D6. Proiecte: surse
- Niciun proiect fără sursă (0/369); toate au URL (sau „Demonstration value”: 18).
- Distribuție: 243 de referințe youtube.com, 44 ct100.ro (presă locală, Costinești), 38 nibiru.net, 19 cinemagia.ro, 17 santorinihotel.ro (blog al unui hotel, pe 17 programe NIBIRU), 17 zilesinopti.ro, 14 music.apple.com (14 `song`, singura sursă), 12 a1.ro.
- „Dubioase/slabe”: programele NIBIRU (84 de proiecte festival/live) stau pe surse secundare (ct100.ro, zilesinopti.ro, blogul hotelului Santorini; 16 proiecte au drept sursă principală hotelul sau presa locală). `dataset-template` spune că „A published lineup establishes shared billing” și nu colaborare, deci riscul e mic: sursa susține „a fost anunțat în lineup”, nu „a lucrat cu”. 14 piese (`song`) citează doar o pagină Apple Music, nu YouTube/label.
- Neverificat de mine: că fiecare URL răspunde sau confirmă creditul (nu am deschis linkurile; regula 7 cere producătorului muzical).

### D7. Dubluri și nume apropiate
- Nicio dublură exactă de titlu sau de nume de Talent (`name` e unic prin schemă).
- Nume care se pot confunda (diferite persoane, după bio și surse): **Andra** (cântăreață, 2,15 M) și **Andra Gogan** (youtuber/cântăreață/voice actor, 6,45 M); **Delia** (Delia Matache, cântăreață, EXT) și **Delia Degan** (tiktoker, GTU); trei „Adrian” (Elicopter, Nicolae, Pov); două „Costel” (Biju, Costel Constantin Bojog); „Cătălin Bordea”/„Cătălin Măruță”; „Mihai” ×3, „Alex” ×3. La o întrebare „Pe ce piese apare Delia?” (Faza 0: 5 credite, a ales Delia Matache) potrivirea funcționează pe numele exact; „Andra” fără nume de familie ar trebui testată (`talentMentions.ambiguous`, de văzut cu agentul A). Pentru demo: „Delia” și „Andra” sunt exact numele cele mai probabile rostite.
- Valoare Reach identică la persoane diferite (verificat în `source`, canale diferite = coincidențe): Carla's Dreams/Jador 1.910.000, Delia Degan/Nicolae Guță 181.000, Alexia Eram/Mariciu 191.000, OSCAR/Petre Ștefan 195.000. Singura identitate reală de canal: Marcel Botezan și Sebastian Barac (@granerror).

## 5. Divizii și entități

### D8. „Global Talent United” vs WBT: nimic nu e schimbat în repo; trebuie confirmat de om
- Ce apare în date și cod (grep în repo, fără `node_modules`/`.next`):
  - `data/seed/divisions.json`: `div_global_talent_united` / „Global Talent United”; id-ul e folosit în 30 de Talente (`talents.json` `divisionId`), în `evaluationCases.ts` („GTU”) și în `docs/05-ops/test-set.md` (caz 9).
  - `data/seed/talents.json`: 35 de `bio`-uri conțin „Global Talent United” (16 cu „reprezentat de”, restul „listat/din portofoliul/nesemnat la”), plus 29 de `source` cu domeniul `globaltalentunited.com`.
  - Cod: `src/server/ai/interpretPrompt.ts:77` (instrucțiune: „GTU is the Division Global Talent United”) și lista de Divizii din prompt (numele vine din date). Teste: `talentPage.test.ts`, `proposal-rows.test.ts`, `extractChecks.test.ts`, `pitchFacts.test.ts`, `summary.test.ts`.
  - UI: numele Diviziei vine din date (`meta.divisions`), culorile din ordinea listei (`division.ts`), deci **nu** există șir „Global Talent United” în `messages/*.json`. Landing: `landing-snapshot.json` conține numele (copie a datelor, v5).
  - Docs: `docs/03-data/dataset-template.md` („Global Talent United... the units that publicly have Talents”, „30 in Global Talent United”). „WBT” apare **doar** în `pregatire/explorare/predare.md` (§7 pct. 5), nicăieri în date, cod sau docs.
- Verificare externă (căutare scurtă, neconcludentă): presa (Forbes România, Business Review) vorbește despre Global Talent United, lansat de Global Records în 2018; un profil LinkedIn al lui Claudiu Ilioiu apare ca General Manager la „WBT” (agenție de endorsement/talente) și Business Review îl citează ca Head of Global Talent United. Sugerează același business, dar **nicio sursă nu spune direct** că GTU a devenit WBT. Nu decid.
- Complicație de model: bio-urile lui INNA, Irina Rimes, Minelli, Alina Eremia, Antonia, Erika Isac spun „semnată la Global Records și reprezentată de Global Talent United”, dar un Talent are **o singură Divizie** (aici Global Records). „Divizie” amestecă deci eticheta (label) și agenția de management; interogarea „din divizii diferite” depinde de această alegere.
- De confirmat de om (cu o sursă de la Global): (1) numele curent al entității și dacă „Global Talent United” mai e folosit public; (2) dacă GTU/WBT e o divizie a Global Records sau entitate separată; (3) dacă ID-ul `div_global_talent_united` rămâne, iar doar `name` se schimbă (schimbare de un câmp în `divisions.json` + `source`-urile `globaltalentunited.com` rămân, dar promptul Interpret se schimbă: lista de Divizii și instrucțiunea „GTU”); (4) dacă bio-urile (35 de apariții) se rescriu.
- Impact dacă se schimbă doar `name`: `dataset-template`, `test-set.md`, `interpretPrompt.ts:77`, teste cu stringul, landing snapshot; re-încălzire prompt (regula 17).

## 6. Reach și Trend

### Ce sunt și cât de vechi
- Reach = numărul public de abonați al canalului YouTube propriu al Talentului, rotunjit (`dataset-template`). Populat: 106/118 (12 fără: Adrian Nicolae, Alex Bogdan, Alexandru Ion, Anca Dinicu, Cătălin Măruță, David Mogan, Denis Matros, Doina Teodoru, Iorga, Khaled Mokhtar, Mihai Morar, Sânziana Negru).
- Dovadă: `talents.source` conține „reachTrend: YouTube @handle (UC…), 2025-12-31 = X, 2026-12-12 = Y” + linkuri vidiq.com (100 de Talente) și socialblade.com (89). Observații: 99 cu 2025-12-31, 88 cu 2026-12-12, 12 cu 2026-12-13, 1 cu 2025-12-12. `updatedAt` Talente: 100 la 2026-12-12, 13 la 2026-12-13, 5 la 2026-12-01.
- Vechime la demo (ianuarie 2027): ~3–6 săptămâni. Valoarea Reach din coloană = ultima observație (12–13 dec. 2026). Trend = comparație 31 dec. 2025 vs 12 dec. 2026, prag 5% (`rising`/`falling`, altfel `stable`): 58 stable, 36 rising, 6 falling, 18 fără.
- Sunt reale: valorile din `source` sunt cifre de pe canale publice prin vidiq/socialblade; **nu am deschis niciun link** (nu am verificat cifrele pe sursă).
- Reach se rotunjește (de ex. 8.410.000), deci „8,41 M” nu e un număr exact.

### D9. Reach spune puțin despre artiști non-YouTube și despre producători
- Simptom: DOMINO apare pe locul 1 la „cu cine ar putea face INNA o piesă?” (scor 83) cu „Reach 2K”, dar și cu avertismentul „Diferență mare de reach” (aceeași valoare apare pe fiecare card în predare §6).
- Verificare DOMINO: 2.000 e corect pentru canalul `@domino.official` (sursa o citează), dar `source` **nu conține nicio observație datată** (doar link spre canal); la fel pentru Bogdan Păun (2.180), Carmen Grebenișan, imoGen (449 K), Paul Iorga (3.000), Tania Popa (541): 6 valori fără dată, deci fără Trend (18 Talente fără Trend = 12 fără Reach + aceste 6). DOMINO e `producer` (compozitor, pianist): numărul de abonați ai canalului lui nu e „reach” în sens de audiență, e canalul unui producător. Reach nu schimbă scorul (`order.ts`: doar departajare, apoi `reach_gap` risc și afișare), deci DOMINO e primul din motive de scor, nu de reach, dar cardul arată „2K” lângă INNA „8,4M” și lasă impresia unei greșeli.
- Același caz: 6 Talente `tiktoker` au Reach de pe YouTube; artiști ca Alexandru Ion/Alex Bogdan (actori) fără Reach.
- Reach intră în: departajarea la scor egal (`order.ts:7`, `groups.ts:57`: suma Reach ai membrilor, mai mare câștigă) — de aceea la egalități primul loc e mereu cel cu Reach mare (INNA/Selly), `reach_gap` (`risks.ts`, raport <1/10), afișare.
- Direcția: de decis dacă Reach rămâne ca „abonați YouTube” etichetat explicit, cu data observației, și ascuns pentru `producer`/`director`; vezi agentul B pentru departajare.
- Legătură C1–C4: **confirmă C3** (egalități decise de Reach, avertisment repetat).

## Ce merge și trebuie păstrat
- Integritatea datelor: `loadDataset("data/seed")` trece (reguli de înregistrare + Graph rules 1–2); 0 proiecte fără sursă; 0 Talente fără credite; 0 titluri duplicate; `gender` completat (83 male, 35 female) în seed și Neon (`tools/d-diff.py`).
- Seed = Neon v8 în conținut (0 rânduri diferite în 23 de tabele, doar formatul `updatedAt`): nu există derivă între ce e în repo și ce rulează live.
- Valorile demo sunt toate marcate în `source` („Demonstration value”, câmp-nivel pentru fee/budget la seriale): 36/36 fees, 18/18 bugete, 5/5 calendar, 4/4 exclusivități, 10/10 branduri. Se pot izola cu un grep, deci golirea e mecanică.
- Valorile demo nu intră în scor (Fee, Budget, calendar, exclusivități): golirea lor nu schimbă clasamentul pasului 1 din demo (`tools/d-effect.ts`: 71/69/69/69/67 identice); schimbă doar cipurile de risc.
- Structura reală a grupului se vede în date (producători comuni, creatori-prezentatori, festivaluri); Delia–The Motans–„Rămâi” există (4 Talente pe același videoclip).
- Surse: toate proiectele și talentele au URL; observațiile de Reach au dată și handle de canal în `source` (100 de Talente).

## Întrebări pentru om
1. **Campaniile fictive (10) scot semnalul `experience` din întrebările de „campanie”.** Dacă le ștergem (cum e decis), „Am nevoie de cineva pentru o campanie de vară” nu mai are niciun Talent cu experiență (toți la 49, egalitate largă). Recomandare: ștergem campaniile, dar nu ascundem problema în UI; agentul B/planul de backend decide ce înlocuiește `experience` la `brand_campaign` (ex. fără componentă, sau punct doar din campanii reale adăugate de Global). Decizie importantă (scor): ducă-se și la agentul de coordonare.
2. **Cum golim brandurile fără să stricăm încărcarea?** Ștergerea brandurilor face `loadDataset` să refuze (Graph rule 1 pe `brandCategories`) și pică 55 de suite. Recomandare: golim și `brandCategories`, îndepărtăm și cele 4 exclusivități, schimbăm `docs/03-data/*` întâi (regula 5 din AGENTS.md cere acord) și rescriem ~37 de teste (lista de la secțiunea 1). Alternativa ieftină: lăsăm brandurile în date și le ascundem doar din UI/prompt, dar campaniile cu Talente reale rămân în istoricul lor și în scor: nu o recomand.
3. **Cele 5 proiecte propuse:** golirea lor scoate Concertul de primăvară și Videoclipul pop-dance din topul „proiecte potrivite”. Fără ele, ce arătăm la „proiecte pentru X”? Recomandare: proiecte reale active (BT Talks, Beach Please, NIBIRU etc.) sunt suficiente (rezultatele cu 8–10 intrări rămân).
4. **Open Roles (3 seriale active):** sunt „brief al producătorului” sau puse de noi? Recomandare: dacă nu vin de la Global, tratăm-le ca demo și le etichetăm („format al emisiunii, aproximativ”) sau le păstrăm doar pe A fost o Glumă/Testul Poligraf unde sunt singurele care permit „doi invitați în același episod”.
5. **Completarea discografiilor** (decizie din predare §12, deja în lista omului): ~25–35 ore-om pentru prio 1+2; cere omului dacă cineva (producătorul muzical) poate verifica creditele și dacă excepția de la predare §10 e acceptată.
6. **WBT/Global Talent United:** vezi D8, 4 puncte de confirmat de la Global.
7. **Tipul lui BRomania** (și al lui Speak/Mihai Bobonete): schimbăm etichetele sau ascundem eticheta de tip pe card?
8. **Titluri:** normalizăm cele ~77 de titluri brute în `data/seed` înainte de demo? Recomandare: da pentru Testul Poligraf (29) și piesele „Official Video” (12), cu un script și 1–2 ore de verificare; atinge ~10 teste/cazuri de evaluare.
9. **Reach pentru producători** (DOMINO 2K): îl ascundem la `producer`/`director` sau îl păstrăm ca „abonați canal”? Impact: îndeosebi la întrebarea „cu cine ar putea face INNA o piesă?”.

## Ce n-am apucat
- Nu am deschis URL-urile din `source` (nu am verificat că fiecare credit/cifră Reach corespunde sursei).
- Nu am verificat alte discografii pe web în afară de INNA și Delia (ordine de mărime); pentru Smiley, Connect-R, Alex Velea, Antonia etc. cifrele din tabel sunt doar din catalog.
- Nu am rulat `npm run typecheck`/`lint` pe copia cu date golite (modific doar JSON, dar nu am verificat).
- Testele rulate pe golire sunt pe o **copie** (`git archive HEAD` în scratchpad, nu în repo); dacă `main` se schimbă, trebuie refăcute (`tools/d-variants.py` + `d-failures.py`).
- Nu am inventariat `talentSkills` (492), `projectAudiences` etc. ca „valori editoriale nemarcate”: le-am doar menționat.
- Nu am făcut simularea golirii cu modelul (promptul se schimbă; nu am încălzit nimic și n-am apelat modelul).
- Nu am verificat pagina Edit/Proposals pe date golite, doar testele de unitate (`proposals/*`).
- Nu am verificat `public/assets/talents/` (portrete) în raport cu 118 Talente.
- `data_version` 8: nu am citit tabelul `proposals`/istoricul importurilor din Neon, doar am dedus din cod.
