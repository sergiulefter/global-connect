# Planul de backend (sesiunea 2)

Sesiunea 1, 19 dec. 2026, pe `main` la `f772257`. Citește întâi `AGENTS.md`, apoi `pregatire/contract.md`,
`pregatire/explorare-constatari.md` (cauzele K1–K9) și `pregatire/decizii.md` (D1–D8). Detalii de cod:
rapoartele din `pregatire/explorare/`.

## Reguli pentru toți pașii

- **Docs înainte de cod.** Fiecare pas începe cu schimbările lui în `docs/`, arătate omului și aprobate. Fără
  aprobare, pasul nu începe. `docs/00-product/product.md` îl schimbă doar cine conduce echipa.
- **Un pas = o ramură și un PR.** Merge doar cu acordul omului. Un push pe `main` ajunge în producție.
- **Folder separat.** Sesiunile 2 și 3 lucrează în worktree-uri diferite (pasul 0).
- **Fișierele comune:** proprietarii sunt în `contract.md` §1. Nu atinge `messages/`, `src/components/`,
  `src/app/app/` (excepție: B1).
- **Modelul** (AGENTS.md regula 17): orice schimbare de prompt, listă sau dată cere încălzire înainte de
  test. `npx tsx pregatire/explorare/tools/trace.ts --prepare` până la `ready`. Înainte de predare:
  verifică producția ultima, raportează RAM și SSD.
- **Un singur test live odată** pe Mac; anunță sesiunea de frontend.
- **Neon se citește liber, nu se scrie** decât la B2, cu aprobarea explicită a omului.
- **Gata pentru orice pas:** `npm run typecheck`, `npm run lint`, `npm test` trec, plus „Gata înseamnă”.

## Pasul 0, făcut de om înainte de ambele sesiuni

Două sesiuni în același folder își schimbă ramura una alteia, iar `pregatire/` nu e în git.
1. Commit pentru fișierele `.md` din `pregatire/` și pentru `pregatire/explorare/`, ca să apară în worktree-uri.
2. `git worktree add ../gc-backend -b backend/b1` și `git worktree add ../gc-frontend -b frontend/f1`.
3. În fiecare: `npm install`, apoi copiază manual `.env.local` și `.env.cloud.local` (sunt ignorate de git; nu se comit).
4. Backend pe portul 3000, frontend pe 3001 (`npm run dev:cloud -- -p 3001`).
5. Răspunsurile la D1 și D2, sau măcar „începe fără ele”.

Unealta de urmărire: `npx tsx pregatire/explorare/tools/trace.ts "întrebare" "continuare"` arată ce
regulă sau model a decis, Query-ul și rezultatul Engine-ului. După B5, adaug-o la ecran (vezi B5).

**Mărimi** (ore de sesiune de agent, estimate, fără aprobări și pauze): mic ~1 h, mediu ~2–3 h, mare ~4 h+.

| Pas | Ce | Mărime | Depinde de | Cauza |
|---|---|---|---|---|
| B1 | Contractul și suita de intenții | mediu | aprobarea docs; ecranul: **D1** | toate |
| B2 | Golirea valorilor inventate, titluri | mediu + omul | D4 | K6 |
| BD | Creditele artiștilor din demo | mult, muncă de om | **D5**, B2 | K6 |
| B3 | Modelul poate scrie tot Query-ul | mediu | B1 | K1, K2, K3 |
| B4 | Refuz și clarificare cu alternative | mic | B1; merge după F4 | K5 |
| B5 | Ecranul și operațiile pe el, evaluarea | mare | **D1**, B3, B4 | K1 |
| B6 | Argumente din credite și ordinea | mare | B1; ordinea: **D2** | K4 |
| B7 | Pitch-ul argumentează | mediu | B6 | K7 |
| B8 | Ștergerea regulilor și a scorului | mediu | **D1**, **D2**, B5, B6, F8 | K1, K4 |
| B9 | Fiabilitatea modelului | mediu | B1; merge după F9; rezerva: D3 | K9 |
| B10 | Repetiția pentru demo | mic | toate | – |

**Ordinea:** B1 → (B2 și B3 în paralel) → B4 → B5; B6 în paralel cu B4–B5 (alte fișiere) → B7 → B9 → B8 → B10.
**Dacă timpul nu ajunge**, se taie în ordinea: B8 (codul vechi rămâne nefolosit, nu strică demo-ul), apoi
partea de limbă din B7. B1–B6, argumentele din B7 și B9 sunt obligatorii pentru scenariile de demo.

---

## B1. Contractul și suita de intenții

**Docs:** `api.md` (interpret, opportunities), `query-spec.md` (`evaluate`, `history.genreIds`, rezultatul
Interpret), `ai.md` Job 1: doar forma răspunsului, `overview.md` Flow 1 și `glossary.md` (Interpret). Textul: din `contract.md`.
Tot acum, dacă omul le aprobă, corecturile D6: `AGENTS.md` regula 11 și §5 (`db:up`), `product.md` F6 și `stack.md` (paginile
amânate). Dacă D1 nu e luată, lasă afară `screen` și `show` și adaugă-le la B5.

**Fișiere:**
- `src/shared/interpretAnswer.ts` (nou): `screenSchema`, uniunea `kind`, `showSchema`, `refusalReasonSchema`,
  `clarifyCodeSchema`. `src/shared/api.ts`: `interpretBodySchema.screen`, `interpretAnswerSchema`.
- `src/shared/query.ts`: `evaluate` (cu regulile din `superRefine`, ca la `projectFacts`, și în
  `findUnknownQueryIds`); `src/shared/condition.ts`: `history.genreIds`.
- `src/shared/opportunity.ts`: `argumentSchema`, `orderCriterionSchema`, `evaluationSchema`; câmpurile opționale.
- `src/shared/selection.ts` (nou): `replaceMember`, `selectedQuery`, `canReplace` și ajutoarele lor, mutate din
  `src/components/conversation-state.ts`, care le re-exportă.
- `src/server/ai/interpret.ts`: adaugă `kind` la răspunsurile de azi, păstrând `query` și `warnings`. Maparea
  motivelor vechi: `contract.md` §2, ultimul paragraf înainte de „Erori noi”.
- `src/shared/errors.ts`: codul `ai_warming` (503), încă nefolosit. `src/shared/api.ts`: `revise.shownTitles`.
- `src/shared/contractExamples.ts` (nou): exemplele; testul separat.
- `tsconfig.json` și `eslint.config.mjs`: exclud `pregatire/**`, altfel ștergerile de la F5, F8 și B8 strică verificările.
- `src/engine/`: `evaluate` întoarce `evaluation` din `projectFacts()` pe fiecare pereche (fără argumente,
  până la B6); `conditions.ts` aplică `genreIds` pe genul proiectului sau al seriei părinte.

**Suita de intenții (nouă, live):** `src/server/ai/intentCases.ts` + `evaluateIntents.ts`, comanda
`npm run test:intents` (adaugă scriptul în `package.json`; comanda se scrie și în `models.md`, secțiunea
„Repeatable catalogue evaluations”). Modelul de urmat: `evaluateCatalogue.ts`.
- Un caz = `{ id, turns: [{ phrasings: string[5], screen?, expect }] }`. `expect` verifică **tipul
  răspunsului**, persoanele și proiectele numite, câmpurile importante ale Query-ului și, la nevoie, că o
  listă de persoane conține sau nu pe cineva. Nu compară Query-ul exact.
- Formulările: una curată, una fără diacritice, una cu o greșeală de tastare, una colocvială, una în engleză.
- **Nucleul:** ~25 de cazuri × 5 formulări: scenariile de demo, rezerva și întrebările din predare §6. **Restul:** celelalte ture
  din `a-intelegere.md` („Turele rulate”), cu o singură formulare. Acolo sunt doar ✓/✗ și problema, deci tu scrii
  răspunsul așteptat, iar **omul aprobă lista**.
- `--subset demo` rulează doar scenariile. O rulare completă înseamnă ~200 de întrebări, ~20 de minute la mediana
  măsurată de ~5 s; între pași folosește subsetul.
- Raportează procentul corect, numărul de retry-uri și timpii. Salvează starea de azi ca bază.

**Gata înseamnă:** `contract.test.ts` validează câte un exemplu JSON pentru fiecare formă; interfața de azi
merge neschimbată; suita rulează pe `main` și există raportul de bază.

## B2. Golirea valorilor inventate și titlurile (D4, D5, D8)

**Docs:** `dataset-template.md` (cifrele, regulile pentru Fees, Budgets, Brands), `product.md` principiul 7
(brandurile fictive dispar), `data-model.md` (mențiunile despre demo), `AGENTS.md` regula 12, `risks.md`, README (cifrele).
`demo-script.md` se rescrie la B10.

**În `data/seed/`:**
1. `talents.json`: `fee: null` la 36, scoate `; fee: Demonstration value` din `source`.
2. `projects.json`: `budget: null` la cele 3 seriale active, scoate marcajul din `source`.
3. Șterge cele 5 proiecte propuse și cele 10 campanii, cu toate rândurile lor din `projectTalents`, `projectRoles`,
   `projectSkills`, `projectGenres`, `projectAudiences`, `projectPlatforms`.
4. Golește `brands.json`, `brandAudiences.json`, `brandCategories.json`, `exclusivities.json`, `unavailability.json`.
   `brandCategories` trebuie golit odată cu brandurile (Graph rule 1).
5. Rămân Open Roles de la Testul Poligraf, BigBro Podcast și A fost o Glumă.
6. Titluri: un script de o singură rulare propune „Serie · Invitat A, Invitat B” și „Artist x Artist ·
   Titlu” pentru cele 29 de la Testul Poligraf și cele 12 „Official Video” (lista în
   `pregatire/explorare/tools/d-titles.py`). Omul verifică tabelul înainte de aplicare.
7. Tipul lui BRomania, dacă omul confirmă (D8.7).
8. Graph rules și regulile de rând trec după golire, fără alte ștergeri (simulat la verificarea planului).
   Rămân 354 de proiecte. Rulează `seedFiles.test.ts` ca să confirmi.

**Cod:** brandul nu mai e oferit ca punct de plecare când `brands` e gol (Select-ul e al frontend-ului, dar
`/api/meta` întoarce lista goală); „Brands” iese din prompt când e goală; `missingNibiruCampaign` și
`standaloneCampaign` (`interpretEvidence.ts`) rămân până la B8. `history.demo` nu mai are date.

**Neon:** `db:import` refuză corecții și ștergeri. Adaugă `--corrections`, valabil doar cu `--baseline <seed vechi>`:
aplică exact diferențele dintre seed-ul vechi și cel nou, doar pe rândurile unde Neon e identic cu cel vechi;
orice altceva oprește importul. Implicit previzualizare; `--apply` cere backup. Teste în `cumulative.test.ts`.
Ștergerile respectă ordinea cheilor străine din `schema.ts`.
`import.ts` refuză azi orice `--apply` dacă există o propunere aprobată. Cu `--corrections`, garda devine: previzualizarea
listează rândurile schimbate prin Edit (`local`), care se păstrează; orice conflict oprește importul.
**Docs:** `stack.md` „Neon” spune azi că nu se deduc ștergeri dintr-un rând lipsă. Se adaugă excepția: doar cu `--corrections`, cu
baseline aprobat și rând identic.

**Teste:** ~60 de teste în 25 de fișiere pică (lista: `d-date.md`, „Rezumat”). Cele care numără se
actualizează. Cele care aveau nevoie de un Fee, un brand sau o exclusivitate concretă trec pe fixture-urile din
`src/engine/testData.ts`. `demo.test.ts` se rescrie pe scenariile din constatări.

**Gata înseamnă:** nicio apariție „Demonstration value” în `data/seed`; previzualizarea pe Neon arată
exact diferențele așteptate și le-a văzut omul; după `--apply` (rulat sau aprobat de om), promptul e
re-încălzit și `test:catalogue -- --live` dă cel puțin 98 din 100 pe cazurile rămase.

## BD. Creditele artiștilor din demo (D5)

Muncă de om, nu de agent: cineva care cunoaște creditele le adună din surse publice, în formatul din `dataset-template.md`.
Ordinea: INNA, Delia, Smiley, Alex Velea, Connect-R (`d-date.md`, prioritățile 1 și 2; D estimează 25–35 de ore-om).
Oprește-te oricând: fiecare artist complet e un câștig. Agentul validează (`seedFiles.test.ts`) și previzualizează importul; omul
aprobă `--apply`. Se termină înainte de înghețarea de la B10, apoi promptul se re-încălzește.

**Gata înseamnă:** la fiecare artist terminat, „Pe ce piese apare {nume}?” i se arată cuiva de la Global fără o piesă mare lipsă.

## B3. Modelul poate scrie tot Query-ul (D1, pasul 1)

**Docs:** `ai.md` Job 1 și secțiunile „Historical questions”, „Checks before presenting a search”, „Role-specific
collaborations”; `query-spec.md` regula 3 (degradarea).

1. `interpret.ts:35`: scoate din `omit` pe `projectFacts` și `pairHistory` (`connectionPreference` doar dacă D2 = A); permite
   `evaluate`, cu regula „fără `screen`” din contract §2. Adaugă în `modelOutputSchema` `notApplied: string[]` (cuvinte exacte din întrebare, ca la
   `unverified`) și `excludeGenreIds` (tradus în condiție `not genreIds`).
2. `interpretPrompt.ts`: descrie `projectFacts`, `pairHistory`, `evaluate`, `notApplied`, `history.genreIds`, cu câte un
   exemplu (nume fictive, ca azi). Reguli noi: `resultType` se scrie explicit la casting, iar „care 3 persoane pentru o
   serie” înseamnă o echipă (`groups`, `groupSize: 3`), cu exemplu: azi modelul scrie `people, limit 3`; o cerere
   dublă răspunde la prima parte și pune cealaltă în `notApplied`; două persoane
   numite și „împreună” = `projectFacts` cu `relationship`; „se potrivesc / de ce / care e mai bun” despre
   persoane numite = `evaluate`; o temă, un sezon sau un ton = `notApplied`; o lună fără an =
   următoarea apariție; „și dacă e pe X?” înlocuiește valoarea. Scoate regulile devenite inutile.
   Ține lungimea promptului sub cea de azi (~53.600 de caractere).
3. Repară regulile care strică răspunsuri bune: ramurile de nume din `checkScope` (`interpretScope.ts:64-100`)
   lucrează pe id-urile din `talentMentions`, nu pe text; lista de cuvinte din `normalizeCasting`
   (`:135-140`) iese; `groupCountProblems` nu mai respinge, doar lasă Query-ul; `individualCasting` prinde „cineva”.
4. Rutele pe text nu mai refuză: când `projectFactQuestion`, `pairQuestion` sau `episodeQuestion` ar întoarce `clarify`,
   întrebarea merge la model. Răspunsurile lor corecte rămân până la B8.
5. Retry-ul (`modelClient.ts:195-215`) nu are voie să schimbe cererea: al doilea răspuns trebuie să
   conțină aceleași persoane și proiecte numite și același `mode` ca primul. Altfel: `clarify: unclear`.
   Eșecul a două încercări devine tot `clarify: unclear`, nu `ai_invalid_output`.
6. Conflictele cunoscute se rezolvă fără retry: Segment sau Genre ca Anchor cu `groups` → devine filtru,
   Anchor `null`. Propoziția din antet arată filtrul, deci nu cere o notă.
7. Genul (D8.1): `interpret.ts:136` respinge azi orice criteriu `gender`. Îl acceptă doar când întrebarea conține un
   cuvânt explicit („artiste”, „femei”, „women”, „bărbați”); niciodată dedus din nume.
8. `trace.ts`: actualizează ordinea rutelor, altfel raportează greșit cine a decis.

**Gata înseamnă:** pe `test:intents`, aceeași bază de formulări: zero erori AI, retry sub 10% (azi ~20%),
corect ≥ 70% pe nucleu (baza exactă o dă B1; pe turele lui A, azi 37%, 29 din 78) la întrebările fără referire la ecran. „Ce au făcut împreună Smiley și Alex Velea?”,
„În ce proiecte au colaborat Smiley și Connect-R și ce rol a avut fiecare?” (cu și fără „Î”) și „Un
featuring pentru MIRA, dar nu trap.” merg pe toate cele 5 formulări. `test:catalogue` nu scade.

## B4. Refuz și clarificare cu alternative

**Docs:** `ai.md` „Out of scope”, `product.md` „Ask outside the supported scope”.

- `src/server/ai/refusal.ts` (nou): din `(reason, persoane, proiecte, current)` construiește `nearest` sau `options`,
  după tabelul din `contract.md` §2. Funcție pură, cu teste; fiecare Query trece prin `parseQuery` și Engine
  (cel puțin un rezultat, altfel nu se oferă).
- Modelul scrie `refusal: { reason }` în loc de `outOfScope: true`. `outsideScope` și `unsupportedRequest` (regex)
  rămân ca scurtătură până la B8, dar trec prin același `refusal.ts`.
- `unsupported` („Asta nu pot face încă”) rămâne doar când niciun alt cod nu se potrivește.
- „Am nevoie de cineva pentru o campanie”: fără brand, public, platformă sau persoană → `clarify: campaign_brief`.

**Gata înseamnă:** toate cele 6 locuri din K5 trec prin `refusal.ts`; fiecare refuz din suita de intenții are
motivul corect, iar butoanele lui dau rezultate pe Neon.

## B5. Ecranul și operațiile pe el (D1, pasul 2)

**Docs:** `product.md` §5 și §8, `ai.md` Job 1 și „Refining the search on screen”, `ask.md:180-181` (textul îl dă
frontend-ului: e proprietarul fișierului).

1. Mesajul către model primește secțiunea `On screen:` din `screen`: cardurile numerotate, cu numele din Active Data și
   marca `selected`; persoanele bifate; dacă există o idee pe ecran. Numai în mesajul utilizatorului,
   ca prefixul cald să nu se schimbe. Cache-ul de răspunsuri (`interpretCache.ts`) include ecranul în cheie.
2. Modelul poate scrie `screen`: `{ op: "select" | "compare" | "replace" | "complete" | "evaluate" | "idea" | "projects" | "revise",
   cards?: number[], people?: string[], keep?: string[], size?: 2|3, requirement?: Condition, request?: string }`. Cardurile se
   indică prin numărul lor, persoanele prin id.
3. `src/server/ai/screenOperation.ts` (nou): validează referințele și execută.
   - `select`, `compare`, `revise` → `kind: "show"`.
   - `replace` → rerulează Engine-ul pe `current`, verifică ordinea, apoi `replaceMember` → `search`.
     Fără card ales, dar cu un singur grup pe ecran sau cu „al doilea nume” după o listă de grupuri:
     se aplică la primul grup. Dacă rămâne ambiguu: `clarify: which_result`.
   - `complete` („păstrează-l pe al doilea și găsește-i doi parteneri”) → persoana ca Anchor, `groups`, criteriile actuale.
   - `evaluate` → `intent: "facts"`, `evaluate` cu persoanele alese după ordinea din contract §3 (merge și fără selecție).
   - `idea`, `projects` → `selectedQuery`.
   - `replace` pe o listă de persoane → exclude persoana și păstrează `limit`.
4. `trace.ts`: trimite `screen` între ture, din răspunsul Engine-ului, și acceptă `--select 2`; nu mai importă
   `src/components/followUp.ts`, pe care F5 îl șterge.

**Gata înseamnă:** scenariul 3 din constatări merge pe toate formulările; toate continuările din `a-intelegere.md` A3 și
A16 dau tipul corect; o notă privată sau un nume scris în client nu poate ajunge în mesaj (test).

## B6. Argumente din credite și ordinea (D2)

**Partea 1 (nu depinde de D2):** `src/engine/arguments.ts` (nou), din prototipul
`pregatire/explorare/tools/b-argumente.ts` și `b-clasament.md` §6. Produce `Argument[]` pentru persoane, grupuri, idei, proiecte
și `evaluation`. Reguli:
- un festival comun e `same_bill`, niciodată `worked_together` (Graph rule 4);
- `connected_via` alege intermediarul cu `closestMiddle`;
- genul seriei se moștenește la episoade; compilațiile nu se numără;
- cel mult 4 argumente, cel care decide ordinea primul; fără credite de tipul cerut → `no_type_credits`.
Listele factuale se ordonează în `engine.ts:59-61` (contract §4).

**Partea 2 (după D2 = B):** ordinea lexicografică, în `order.ts`, cu `order` în răspuns:

| Tipul cererii | Ordinea |
|---|---|
| Invitat la o emisiune | `distinct_shows` ↓, `host_link` (direct, prin cineva, nimic), `last_appearance` ↓ |
| Piesă sau videoclip cu un artist | `genre_songs` ↓, `music_partners` ↓, `shared_producers` ↓, `last_credit` ↓; implicit fără producători și regizori |
| Echipă de 2–3 | `pairs_worked` ↓ (sau `pairs_new` dacă omul cere oameni noi), `format_experience` ↓, `last_credit` ↓ |
| Proiecte pentru o persoană | `open_role`, `type_credits` ↓, `last_credit` ↓ |
| Orice altceva (gen, public, fără punct de plecare) | `type_credits` sau `credit_count` ↓, `last_credit` ↓ |

Ultimul criteriu e mereu `name`. `limit` și eligibilitatea (`candidates.ts`, `conditions.ts`, `capacity.ts`, `positions.ts`,
`groupConditions.ts`) rămân neschimbate. Grupurile se clasează și se taie **înainte** de explicații
(`groups.ts`, `projectGroups.ts`): tăierea trebuie să folosească noua cheie de ordine, altfel grupurile bune
se pierd. Calculează cheia din numere ținute pe pereche și pe persoană, nu din `Argument[]`, ca să rămână rapidă.

**Docs:** `engine.md` pașii 4–6 și exemplele lucrate, `glossary.md` (Opportunity Score, Reason → Argument), `product.md` F4, F5.

**Dacă D2 = A:** doar partea 1, plus reparațiile din `b-clasament.md` §6 „Varianta A”.

**Gata înseamnă:** pe toate cele 118 persoane, 32 de proiecte active și 12 genuri (`b-ties.ts` adaptat), locul 1 e la
egalitate înainte de `name` în cel mult 10% din căutări cu cel puțin 2 rezultate; fiecare argument are proiect și sursă;
`engine.md` și testele descriu aceeași ordine; timpul pentru grupuri de 3 nu crește peste 2× față de azi.

## B7. Pitch-ul argumentează (K7)

**Docs:** `ai.md` Job 3 și „Revising the idea”.

1. `pitchFacts.ts`: primește `arguments` de la B6. Scoate linia „Skip discussion of audiences…” (`:186`).
2. `pitchPrompt.ts`: regula 7 devine „Spune în cel mult o propoziție de ce ei, citând un titlu din fapte”. Titlurile
   citate se verifică determinist că sunt în fapte. Șterge „Leave the audience analysis to the card”.
3. `pitchDirection.ts`: șterge listele `places` și `devices`. „Altă idee” primește titlurile ideilor deja arătate (`revise.shownTitles`), cu cererea
   de a fi diferită. Lista de formate din catalog intră doar la cerere sau cu un proiect ca Anchor (−2 s).
4. `pitchConstraints.ts`: o cerere nerecunoscută („mai amuzant”, „pentru un public mai tânăr”) se păstrează ca notă
   pe lanț, nu ca regulă verificată; „public” nu mai înseamnă public în scenă.
5. Etichetele de date în limba Pitch-ului (fără „Storytelling” în textul românesc).
6. Regula 17 pentru Pitch, separat de Interpret. README, secțiunea „Pitch quality checks”, descrie ingredientele: se scoate.

**Gata înseamnă:** pe scenariile A–D din `c-pitch.md` §4, 3 rulări fiecare: fiecare Pitch citează cel puțin un credit
real; nicio colaborare inventată; „mai amuzant” → „pe TikTok, 30 de secunde” păstrează ambele; ideile a două grupuri
diferite nu au același titlu sau același loc. Un vorbitor nativ citește textele; greșelile se numără și se raportează.

## B8. Curățarea (după F8)

Ștergere în grupuri mici, fiecare verificat cu `test:intents`; dacă un grup scade rezultatul, rămâne și se notează de ce.
- **Reguli pe text:** lista cu „Șters? = da” din `a-intelegere.md`, „Inventarul regulilor pe text”; testele care cer
  `model.sent` gol pe o frază exactă se șterg, celelalte trec pe răspunsuri înregistrate ale modelului.
- **Scorul (D2 = B):** `values.ts`, `profiles.ts`, `fraction.ts`, `scorePerson.ts`, `scoreGroup.ts`, `scoreProjectGroup.ts`, `unknowns.ts`, partea de scor
  din `pairs.ts`, `reach_gap` din `risks.ts`; câmpurile `score`, `reasons`, `risks`, `unknowns`, `profile`, `goal`, `connectionPreference` și
  testele lor. `pitchReasons.ts` și `evaluationL6.ts` trec pe argumente. Câmpurile ies și din prompt (regula 17).
- **Compatibilitatea:** `query` și `warnings` din refuzuri, motivele vechi, `InterpretRefusal` dacă nu mai e folosit.

**Docs:** `AGENTS.md` regula 8, README (Opportunity Score), `stack.md` „Landing story” (textul cerut de F8), `query-spec.md` (câmpurile scoase), `ai.md` (secțiunile pe cazuri: „Checks before presenting a search”, „Film
appearances…”, „Role-specific collaborations” se scurtează la regulile rămase), `glossary.md`.

**Gata înseamnă:** suitele `test:intents` și `test:catalogue` nu scad; `src/server/ai/interpret*.ts` are sub ~1.200 de linii
(azi 2.201); niciun fișier din `src/` nu mai importă codul șters.

## B9. Fiabilitatea modelului (K9, D3)

**Docs:** `ai.md` „The model client”, `models.md` (timeout-urile, secțiunea pentru ziua prezentării → „Ziua demo-ului”), `risks.md`.

1. Timeout total pe întrebare: 25 s, retry inclus. La 202 (`preparing`) serverul nu mai așteaptă până la 240 s
   (`modelClient.ts:155-165`): întoarce imediat `ai_warming`. Codul nou intră în `src/shared/errors.ts`.
2. O pagină HTML cu status 200 de la gateway devine `ai_unreachable`. `Pool` primește `connectionTimeoutMillis` (5 s).
3. `AI_TIMEOUT_MS`: o singură valoare în `.env.example`, `ai.md`, `models.md` și cod.
4. Rezerva (după D3): configurarea furnizorului în secretele Worker-ului o face omul. Rulează o singură dată
   `test:intents` pe scenariile de demo cu furnizorul extern; scrie rezultatul în `models.md`.
5. Lista pentru ziua demo-ului în `models.md`: Mac pornit, `prepare` → `ready`, cele 4 scenarii, comutarea pe rezervă.

**Gata înseamnă:** cu un server fals care întârzie, întoarce HTML, 202 sau un JSON greșit, fiecare caz dă codul corect în
timpul promis (`pregatire/explorare/tools/f-*` are simulările).

## B10. Repetiția pentru demo

- `demo-script.md` rescris pe cele 4 scenarii din constatări, fără date fixe: „luna viitoare” se verifică pe data demo-ului.
- Disponibilitatea prin Edit: un pas opțional, cu date spuse pe loc, anulat imediat după demo.
- Fiecare scenariu: 5 formulări, apoi conversația întreagă de 3 ori la rând, pe producție, în română și în engleză.
- Înghețarea: cu 2 zile înainte, fără importuri și fără schimbări de prompt. În ziua demo-ului, `prepare` din nou.
- Șterge `pregatire/explorare/tools/` după ce ambele sesiuni au terminat.

**Gata înseamnă:** toate trec de 3 ori la rând; raportul include timpii și starea RAM/SSD pe producție.
