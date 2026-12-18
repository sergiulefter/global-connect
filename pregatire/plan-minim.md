# Varianta mică de lucru, până la prezentare

Scris pe 19 decembrie 2026, corectat în aceeași zi după a doua opinie a sesiunii 1. Înlocuiește, ca ordine
și întindere, `plan-backend.md` și `plan-frontend.md`. Cele două planuri mari rămân valabile ca **meniu** și ca
sursă de detalii: fiecare punct de mai jos trimite la pașii lor.

## De ce o variantă mică

Planurile complete înseamnă ~35–50 de ore de agent plus aprobări, prea mult pentru etapa asta. Ținta acum e să
**putem prezenta**:
- cele 4 scenarii din `explorare-constatari.md` merg sigur (scenariile 3 și 4 cu schimbările de la „Scenariile”);
- o întrebare liberă din public nu primește niciodată un răspuns greșit spus cu încredere (o clarificare
  sau un refuz cu alternativă sunt acceptabile);
- în aplicație (`/app`) nu apare nicio valoare inventată și niciun jargon intern.

Bugetul: **~10–12 ore de agent**, în 2–3 sesiuni (estimare). Dacă un punct depășește de două ori estimarea, te
oprești și îl întrebi pe Alex.

## Cum lucrăm

- **Ramura de integrare `v2`**, din `main`. Backend-ul lucrează pe `v2-backend`, frontend-ul pe `v2-frontend`, fiecare
  în worktree-ul lui (pasul 0 din `plan-backend.md`, cu aceste nume de ramuri). Ambele intră în `v2`. `main` rămâne
  neatins până când totul e gata, apoi un singur merge. Consecință: **nu e nevoie de compatibilitate** între client
  vechi și server nou. Ignoră regulile „aditiv până la B8” din `contract.md` §1.1 și §2 „Compatibilitatea”.
- **Formele răspunsurilor:** cele din secțiunea următoare, nu cele din `contract.md`.
- **Proprietarii fișierelor:** ca în `contract.md` §1.3.
- **Docs înainte de cod**, dar puține și strânse. Alex aprobă o singură dată, la început, schimbările de docs pentru
  toate punctele de mai jos. `product.md` se schimbă doar cu acordul team lead-ului. Aici e atins doar
  principiul 7, la punctul 2.
- **`data/seed`:** nimeni altcineva nu modifică fișierele cât durează punctul 2. Loturile noi de date intră după.
- **Modelul:** regula 17 din `AGENTS.md`. Orice schimbare de prompt se încălzește înainte de test, iar testele rulează
  unul câte unul pe Mac.
- **Verificarea:** `npx tsx pregatire/explorare/tools/trace.ts`. Fără suita nouă de ~200 de întrebări (B1).

## Formele comune (backend, primul lucru, ~0,5 h)

Intră în `v2` înainte ca vreuna dintre sesiuni să scrie altceva. Fără `kind`, fără `screen`.
- Răspunsul de la `/api/ai/interpret` rămâne `{ query, warnings }` și primește:
  - `notApplied: string[]` (max 5): cuvintele exacte din întrebare care n-au putut deveni filtru;
  - `nearest: Query[]` (max 3): căutări valide, oferite ca butoane la un refuz.
- `scopeReasonSchema` (`src/shared/api.ts`) primește în plus `price`, `plan`, `popularity`, `chat`, `campaign_brief` și
  `idea_request`. Pentru „alege întâi din listă” se folosește motivul existent `selection`.
- În ieșirea modelului, `outOfScope` acceptă pe lângă `true` și unul dintre motivele `selection`, `idea_request`, `price`, `plan`,
  `popularity`, `chat`, `campaign_brief`.
- `tsconfig.json` și `eslint.config.mjs` exclud `pregatire/**`.

## Ce facem

### 0. Proba butoanelor (frontend, 10 minute, înainte de orice)

Scenariul 3 se sprijină pe butoane care există, dar pe care nu le-am testat cap la cap. Pe `npm run dev:cloud`: „Vreau doi
invitați care nu au mai lucrat împreună, pentru Testul Poligraf” → „Alege” pe un card → schimbă al doilea membru. Rezultatul
trebuie să păstreze primul membru. Dacă nu merge, oprește-te și spune-i lui Alex.

### 1. Modelul are voie să scrie ce îi lipsește (backend, ~3–4 h)

Din `plan-backend.md` B3, punctele 1–8, **fără** `evaluate` și fără nimic legat de `screen`:
- `projectFacts` iese din `omit` (`interpret.ts:35`);
- **orice întrebare cu două persoane numite și „împreună”** („au cântat vreodată împreună?”, „ce legătură au X și Y?”, „se
  potrivesc X și Y?”) devine `projectFacts` cu `relationship`;
- `pairHistory` **nu** se deschide modelului, cu condiția ca regula de mai sus să treacă verificările. Dacă una dintre aceste
  întrebări nu ajunge la `projectFacts`, nu o acoperi cu o regulă pe text: spune-i lui Alex. Regulile existente pentru
  `pairHistory` (`interpretPairs.ts`) rămân;
- `notApplied`, inclusiv pentru a doua parte a unei cereri duble;
- `excludeGenreIds` acceptat și tradus în condiție;
- `checkScope` lucrează pe id-uri, iar lista de cuvinte din `normalizeCasting` iese;
- `groupCountProblems` nu mai respinge, iar `individualCasting` prinde „cineva”;
- rutele pe text nu mai refuză, ci trimit întrebarea la model;
- retry-ul nu are voie să schimbe persoanele, proiectele sau `mode`. Altfel: clarificare;
- conflictele cunoscute se degradează fără retry (B3.6);
- genul doar când e cerut explicit (B3.7);
- lunile fără an înseamnă următoarea apariție;
- `trace.ts` e adus la zi.

**Două reguli de prompt pentru continuări**, fiecare cu exemplu și contraexemplu:

| Situația | Exemplu | Ce scrie modelul | Contraexemplu: rămâne căutare |
|---|---|---|---|
| Se referă la un rezultat de pe ecran, fără să numească pe cineva | „se potrivesc împreună?”, „schimbă-l pe al doilea”, „de ce ăștia?” | motivul `selection` („Alege întâi un rezultat din listă.”) | „doar oameni care au mai fost invitați la podcasturi”, „fără externi”: adaugă un filtru, deci `refine` |
| `Current search` are `resultType: "ideas"` și cererea e doar de stil | „mai amuzant”, „pe TikTok” | motivul `idea_request` („Scrie cererea în caseta ideii.”) | „aceeași idee, dar cu INNA în loc de Delia” schimbă oamenii; „o idee pentru Delia și The Motans pe TikTok” e o cerere nouă |

Ținta mai mică de lungime a promptului (B3.2) rămâne.

**Gata înseamnă**, rulat cu `trace.ts`:
- merg pe 5 formulări fiecare (curată, fără diacritice, cu o greșeală de tastare, colocvială, în engleză):
  - „Ce au făcut împreună Smiley și Alex Velea?”;
  - „În ce proiecte au colaborat Smiley și Connect-R și ce rol a avut fiecare?” (cu și fără „Î”);
  - „Delia și The Motans au cântat vreodată împreună?”;
  - „Un featuring pentru MIRA, dar nu trap.”;
- „ce legătură au Smiley și Connect-R?” ajunge tot la `projectFacts` cu `relationship`;
- cele două reguli de prompt dau motivul corect pe fiecare exemplu din tabel, iar contraexemplele rămân căutări;
- rafinările care mergeau înainte merg la fel („dar în podcasturi?”, „doar oameni care au mai fost invitați la podcasturi”,
  „doar artiști, fără producători”);
- ~20 de ture din `a-intelegere.md` („Turele rulate”, cele marcate ✗) nu dau nicio eroare AI și niciun răspuns greșit
  spus cu încredere.

**Dacă trece de 6 ore:** te oprești după faptele despre doi oameni, `notApplied` și cele două reguli de prompt.

### 2. Scoaterea datelor inventate (backend, ~2 h, plus omul)

Din `plan-backend.md` B2, punctele 1–5 și 8. Punctul 7 (BRomania) doar dacă Alex confirmă. Punctul 6 (titlurile Testul
Poligraf și „Official Video”) e **primul lucru opțional**, pentru că titlurile se văd în scenariul 1.
- Open Roles rămân, cu eticheta „format al emisiunii, estimat” (D4.2).
- Brandul nu mai e oferit ca punct de plecare, iar „Brands” iese din prompt când lista e goală.
- **Neon: fără unealta nouă `--corrections`.** Se încarcă o bază Neon nouă, cu `db:push` și `db:seed`, din seed-ul golit. Baza veche
  rămâne ca backup. Baza o creează și adresa o schimbă Alex.
- Testele care pică (~60) se actualizează ca în B2, „Teste”.
- Prompt re-încălzit.

**Gata înseamnă:** nicio apariție „Demonstration value” în `data/seed`; nicio campanie fictivă în creditele unui artist;
`test:catalogue` dă cel puțin 98% **pe cazurile rămase** (unele folosesc campaniile șterse și ies din suită).

### 3. Clasamentul, curățat ieftin (backend și frontend, ~1,5 h)

Nu facem B6 și nici D2 în varianta completă. Legătura implicită rămâne cum e: niciun scenariu nu depinde de ea.
- **Frontend:** de pe card dispar cifra de scor, „Locul 1”, „De ce primul”, „ordinea lor nu contează”, „?N”, avertismentul
  `reach_gap` și onorariul. Toate cardurile au aceeași mărime. Scorul poate rămâne mic, în „Detalii”.
- **Motivele de pe card:** 1–2 propoziții, fără puncte, doar din `connection` și `experience`, cu proiectul numit. Publicul, genul,
  abilitățile și „din casă” vin din etichete puse de mână, deci stau doar în „Detalii”. Dacă niciunul dintre cele două
  motive nu are un proiect în spate, cardul spune asta.
- **Fără date, spus clar:** când Query-ul are perioadă, deasupra listei apare „Nu avem date despre disponibilitate.”; când are
  buget, „Nu avem date despre onorarii.”. După golire, aplicația nu mai știe cine e ocupat și consideră onorariul lipsă 0
  (`src/engine/risks.ts`), iar avertismentul de azi despre disponibilitate apare doar fără perioadă (`src/engine/unknowns.ts`).
  Linia dispare doar dacă persoanele din listă au aceste date, de exemplu adăugate prin Edit.
- **Backend:** listele factuale se ordonează după numărul de credite, apoi după data ultimului credit, apoi după nume (`contract.md` §4,
  ultimul paragraf; `engine.ts:59-61`), cu regula scrisă în `engine.md`.

**Gata înseamnă:** la „Cine a fost invitat la Testul Poligraf de mai multe ori?” primul e cel cu cele mai multe apariții; la
„Cine ar merge ca invitat la Testul Poligraf și de ce?” fiecare motiv de pe card numește un proiect real; la „cine e liber în
februarie pentru Testul Poligraf?” apare linia despre disponibilitate.

### 4. Refuzuri care ajută (backend și frontend, ~1–2 h)

- **Backend:** refuzurile din `outsideScope` primesc motiv (`price`, `plan`, `popularity`, `chat`), iar „am nevoie de cineva
  pentru o campanie” fără brand, public sau platformă devine `campaign_brief`. Pentru `price` și `chat` serverul dă 1–3 căutări
  valide (`nearest`), ca în tabelul din `contract.md` §2. Restul din B4 nu se face.
- **Frontend:** dispare prefixul „Rezultatele sunt de la căutarea anterioară”. Fiecare motiv are textul lui (cheile
  `warnings.<motiv>`, cu textele `refusal.*` și `clarify.campaign_brief` din `plan-frontend.md`), iar căutările din `nearest` devin
  butoane. `warnings.selection` devine „Alege întâi un rezultat din listă, apoi folosește butoanele de sub conversație.”, iar
  `warnings.idea_request` e „Scrie cererea în caseta ideii.”. Nu e nevoie de tipul nou de tură din F4.

**Gata înseamnă:** „cat costa inna”, „Fă-mi un plan de campanie.”, „Am nevoie de cineva pentru o campanie de vară” și „ce
poți să faci?” primesc un motiv potrivit și, unde există, un buton care dă rezultate.

### 5. Curățenie pe ecran (frontend, ~2–3 h)

Din `plan-frontend.md`:
- **F2.1–F2.2:** o propoziție deasupra răspunsului cu ce s-a înțeles (`describeQuery`) și linia „Nu am putut filtra după
  «…»” din `notApplied`. E singurul loc în care omul vede dacă a fost înțeles.
- **F2.3–F2.4:** chip-urile și ce dispare de pe ecran.
- **F2.5, textele din `e-interfata.md` §2:** toate etichetele de pe ecranele de răspuns: antetul, cardul și „Detalii”. Fără Edit și
  fără landing. „Gen” se separă în „Gen muzical” și „Femeie / bărbat”.
- **F2.6:** fără „0 branduri” pe ecranul de start.
- **F2.7:** linia „Catalogul e parțial…”.
- **F5.2:** „Detalii” nu mai selectează pe ascuns (`page.tsx:266-267`).

**Gata înseamnă:** la 1440 px primul rezultat începe sub 25% din înălțimea ecranului. Pe antet, card și „Detalii” nu apare
niciun termen din glosar (Talent, Query, Anchor, punctaj, segment, reach), în nicio limbă.

## Scenariile, cum se prezintă

1. **Memoria colaborărilor:** ca în constatări.
2. **Cine și de ce:** ca în constatări. Motivele vin din credite.
3. **Schimbă unul, păstrează restul:** prima tură scrisă, a doua din butoane. A treia devine „Ce au făcut împreună X și Y?”, cu numele
   de pe card; „nicio colaborare documentată” e un răspuns bun, pentru că s-au cerut oameni care nu au lucrat împreună.
4. **Ideea:** „mai amuzant” se scrie în caseta ideii, nu în chat.

Demo-ul se deschide direct la `/app`. Landing-ul are încă scoruri și text despre branduri fictive, deci **adresa principală nu se
folosește** la prezentare.

## Ce NU facem acum

Rămân pentru etapa următoare:
- operațiile scrise despre ce e pe ecran („schimbă al doilea”, „păstrează-l pe X”): B5, F5;
- modulul de argumente și ordinea nouă (B6), legătura implicită, Pitch-ul refăcut (B7);
- suita de intenții (B1) și stratul de compatibilitate;
- curățarea codului vechi (B8, F8), landing-ul, împărțirea `page.tsx` (F1);
- rezerva externă pentru model (B9.4), unealta `--corrections`.

**Opțional, în ordinea asta, doar dacă rămâne timp:** titlurile (B2.6); „Modelul se pregătește…” (F9.1); modul de prezentare (F9.3);
animațiile pe Glob (F6); chat-ul pe tot ecranul (F7). Discografiile (BD) se fac separat, dacă e timp.

## Ordinea

- **Întâi:** formele comune (backend) și proba butoanelor (frontend).
- **Backend:** 1 → 2 → partea de backend din 3 și 4.
- **Frontend:** 5 → partea de frontend din 3 și 4. În paralel cu backend-ul; până ajung datele noi, testează cu răspunsurile
  de azi.
- **La final, împreună:**
  - cele 4 scenarii, fiecare tură pe 5 formulări, apoi conversația întreagă de 3 ori la rând, pe Mac, în română. În
    engleză, o singură trecere;
  - 5 continuări de tipul „schimbă al doilea”: toate cer să alegi din listă, niciuna nu pornește o căutare nouă;
  - capturi la 1440 și 375 px;
  - înghețarea: cu 2 zile înainte de întâlnire, fără importuri și fără schimbări de prompt;
  - o filmare a celor 4 scenarii (~30 de minute, Alex). E singura rezervă dacă pică Mac-ul;
  - în ziua demo-ului, `prepare` până la `ready`, pentru că promptul conține data.

## Ce rezolvă și ce nu

**Rezolvă:**
- răspunsurile greșite la faptele despre doi oameni și refuzurile la întrebări normale (K1, K2);
- cerințele pierdute fără semn (K3);
- egalitățile și motivele fără sens afișate (K4, parțial);
- refuzurile (K5) și datele inventate din aplicație (K6, parțial);
- cea mai mare parte din zgomotul de pe ecran (K8).

**Nu rezolvă:**
- continuările scrise despre ce e pe ecran (primesc o clarificare, nu un răspuns);
- ordinea internă bazată pe scor;
- discografiile subțiri;
- Pitch-ul repetitiv;
- dependența de un singur Mac.

Pentru un demo condus de noi e suficient.
