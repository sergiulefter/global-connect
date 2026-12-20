# Predare: Global Connect, ramura v2

Scris pe 19–20 decembrie 2026, pentru Sergiu, de la Alex (cu agenții lui). Ținta de lucru a fost un demo
pentru Global Records în care nicio întrebare nu primește un răspuns greșit spus cu încredere și nu apare
nicio valoare inventată. Viziunea produsului rămâne cea pe care o știm deja; aici sunt doar schimbările,
motivele lor și ce a rămas.

## 1. Unde suntem

- Tot lucrul e pe ramura **`v2`**. `main` e neatins (`f772257`, PR 79). Nimic nu e în producție.
- **Neon are încă datele vechi** (Data Version 8). Codul de pe `v2` a fost testat pe `data/seed`.
- Verificările locale trec (typecheck, lint, 1433 de teste în 116 fișiere, build). Rezultatele pe model sunt la §5.
- Ce n-a fost verificat e la §6, în ordinea în care l-aș face.

## 2. Momentele în care ne-am schimbat abordarea

1. **Regulile pe text.** Fiecare greșeală de interpretare primea o regulă nouă pe frază, până la ~2.450 de
   linii în `interpret*.ts`, care refuzau întrebări normale („În ce proiecte a apărut INNA?”) sau le
   rescriau greșit. Testul cu 78 de întrebări naturale: 29 corecte (37%). Abordarea nouă: modelul scrie
   câmpurile Query-ului, inclusiv cele care îi erau ascunse; regulile rămase doar verifică răspunsul față
   de date (id-uri care există, nume care chiar apar în întrebare, retry care nu schimbă persoanele, nicio
   presupunere de gen). Regulile care citesc fraze ca să refuze sau să ocolească modelul au ieșit.
2. **Scorul afișat.** Opportunity Score e construit mai ales din etichete puse de mână și avea egalitate pe
   primul loc în 53 din 118 căutări. Engine-ul determinist rămâne neschimbat, dar cardul nu mai arată scor,
   loc sau „De ce primul”. Motivele de pe card numesc proiecte reale; scorul e doar în „Detalii”.
3. **Datele demonstrative.** Erau acceptate dacă erau marcate. În fața unui client real nu mai apar deloc:
   valorile au ieșit din seed, câmpurile și codul rămân, iar datele reale intră doar când le dă un client.
4. **Ținta.** De la „să meargă orice întrebare” la „niciun răspuns greșit spus cu încredere”. O clarificare
   sau un refuz cu motiv și cu o alternativă care dă rezultate e un răspuns bun.
5. **Mărimea planului.** Explorarea (6 agenți) a produs planuri complete de ~35–50 de ore. Am făcut doar
   varianta mică; planurile complete rămân ca meniu (§8).
6. **Neon.** Importurile cumulative nu șterg rânduri, deci un seed din care am scos înregistrări intră într-o
   **bază nouă și goală** (`db:push`, `db:seed`), iar cea veche rămâne backup. Fără unealtă de corecturi.
7. **Ecranul.** Split-ul (chat lângă Glob) rămâne modul implicit. S-a adăugat chatul pe tot ecranul, dar
   răspunsul rămâne carduri, nu text.

## 3. Ce s-a schimbat pe v2

### Date (`data/seed`)
- 0 branduri, 0 exclusivități, 0 indisponibilități, 0 categorii și audiențe de brand.
- Niciun onorariu, niciun buget; proiectele demo propuse și campaniile fictive (creditate pe artiști reali)
  au ieșit. Rămân 354 de proiecte.
- Open Roles rămân, etichetate pe ecran ca estimare a formatului.
- Titlurile Testul Poligraf și „Official Video” normalizate.

### Interpret
- Răspunsul `/api/ai/interpret` are în plus `notApplied` (max 5: cuvintele din întrebare care n-au devenit
  filtru) și `nearest` (max 3: căutări valide oferite ca butoane la un refuz). Răspunsul e validat cu Zod la
  ieșire.
- Motive noi de refuz: `price`, `plan`, `popularity`, `chat`, `campaign_brief`, `idea_request`. Modelul poate
  scrie motivul în `outOfScope`.
- Modelul poate scrie `projectFacts` (ieșit din `omit`) și `excludeGenreIds`. Două persoane numite plus
  „împreună” devin fapte despre relație.
- Retry-ul nu are voie să schimbe persoanele, proiectele sau `mode` (`sameRequest`). Două răspunsuri
  invalide la rând devin clarificare, nu eroare AI.
- Genul doar când e cerut explicit. „Cineva” înseamnă o persoană.
- `interpret*.ts` fără teste: **2.450 → 1.801 linii** (pe `main`: 2.201). Șterse: regulile adăugate pe v2
  (podcast, cuvintele de gen, „doar dintre ei”); cele dinainte de model (excluderi, subiect nou, fapte despre
  proiecte, preț/plan/popularitate/chat, plasarea în proiecte, episoade, cereri nesuportate, NIBIRU); de după
  model, scurtătura pentru producători și rescrierea creditelor muzicale. Cazurile lor au trecut în prompt ca
  exemple cu contraexemple. Rămase intenționat: regulile pentru filme, liste de participanți, mărimea
  grupului (scoaterea lor a schimbat un singur rezultat din 289) și cele pentru perechi și preferința de
  chimie (decizia D9, §7).

### Engine și răspuns
- Listele factuale se ordonează după numărul de credite, apoi data ultimului credit, apoi nume (scris în
  `engine.md`).
- `availabilityKnown` în răspuns: cu o perioadă în Query și fără date de indisponibilitate apare „Nu avem
  date despre disponibilitate.”; cu buget, „Nu avem date despre onorarii.”.

### Ecran
- Cardurile au aceeași mărime; fără scor, loc, „De ce primul”, „?N”, `reach_gap` și onorariu.
- Motivele de pe card vin din conexiune și experiență, cu proiectul numit.
- O propoziție deasupra răspunsului spune ce s-a înțeles, plus „Nu am putut filtra după «…»” din `notApplied`.
- Etichete în limbaj simplu pe antet, card și „Detalii” („Gen” separat în gen muzical și femeie/bărbat).
- Fără „0 branduri” pe ecranul de start; linia „Catalogul e parțial…”; „Detalii” nu mai selectează pe ascuns.
- Refuzurile au textul lor și butoanele din `nearest`; a dispărut prefixul „Rezultatele sunt de la căutarea
  anterioară”.
- Landing: textul nu mai pomenește branduri fictive, date demonstrative sau scoruri.
- Chat pe tot ecranul (F7), comutat din antetul conversației de la 1024 px, salvat în `localStorage`.
- Animații pe Glob la căutare (F6): camera se apropie de primele rezultate; la faptele despre doi oameni se
  aprind persoanele și proiectele comune.
- Primul rezultat începe la 23,9% din înălțime la 1440 px (era ~44%); fără derulare orizontală la 375 px.
- **Textul răspunsului** (ramura v2-anim, intrată în v2). **Cauza textului brut:** Engine-ul trimite corect doar
  id-uri, dar ecranul le transforma direct în titlul integral din catalog, fără o formă scurtă. Motivul de pe card
  punea în aceeași frază două titluri ale unei legături indirecte și câte un titlu pentru fiecare membru, iar
  titlurile conțin ele însele „·”, virgule și „și”. Fiecare componentă (fapte, idei, riscuri, chip-uri, condiții,
  comparație) lipea singură fragmentele și nu exista nicio regulă, limită sau test despre ce stă pe card și ce stă
  în „Detalii”.
- Regula e în `design-system.md` („Text of an answer”), `ask.md` și `card-detail.md`: cine, un singur motiv cu un
  singur proiect pe numele scurt, „+N” pentru rest, cel mult 110 caractere. Titlurile complete sunt în „Detalii”.
  Tot textul vine din `src/i18n/cardText.ts` și `titles.ts`; testele pică la două proiecte într-un motiv sau la o
  linie peste limită.
- Cardul arată și cine îndeplinește fiecare condiție din întrebare („Ștefania: la „NIBIRU””). Ce e valabil pentru
  toate cardurile se spune o dată, deasupra listei. Chip-ul cu mai multe condiții arată numărul lor, nu text tăiat.
- Chatul pe tot ecranul are carduri pe două coloane, cu „Detalii” lângă listă și Globul în fundal. Comutarea
  păstrează aceleași carduri și e o singură mișcare (instantanee la `prefers-reduced-motion`).
- „Detalii” începe cu motivul de pe card și trece prin tot clasamentul, nu doar prin primele trei rezultate. Pe Glob,
  numele proiectelor nu mai acoperă portretele persoanelor din răspuns.

### Docs
- `product.md`: F1–F4 și principiul 7 (fără branduri până la unele reale aprobate; Open Roles ca estimare).
  **Are nevoie de OK-ul tău.**
- `AGENTS.md` regula 12, `stack.md` (Dataset care scoate înregistrări → Store nou), `ai.md`, `api.md`,
  `engine.md`, `query-spec.md`, `ask.md`, `card-detail.md`, `dataset-template.md`, `design-system.md`,
  `i18n.md`, `glossary.md`, `demo-script.md`.

## 4. Cum se leagă de roadmap-ul tău

**Merge în aceeași direcție:** #16 (nu afirmi o absență fără acoperire), #25 (onorarii reale vs.
demonstrative; noi le-am scos de tot), #15a/#15b (faptele despre relație acoperă o parte), REL-B și REL-C
(sunt exact pașii următori), #26 (dreptul de folosire, înainte de orice ofertă), #21/#21b (testul cu
producători, după prezentare).

**Unde se ciocnește:**
- **Neon.** Roadmap-ul spune că Neon e Store-ul comun, iar importurile tale sunt cumulative. Seed-ul de
  referință s-a schimbat: lotul V2 (#19b) și orice import viitor trebuie să pornească de la seed-ul de pe
  v2, în baza nouă. Altfel datele inventate revin.
- **Conversația (#6b, #6d, #7).** Se sprijină pe Interpret, din care au ieșit ~650 de linii. Setul nostru de
  continuări trece, dar regresia ta de la #6b („de fapt hai să ne întoarcem înapoi la toți”) nu e sigur
  testată.
- **#13 (preferința de chimie).** „Acum prefer chimie demonstrată” e acum refuzat (înainte adăuga pe ascuns
  perioada decembrie 2026). Decizia e D9.
- **Două liste de sarcini.** Roadmap-ul tău e singura listă activă; punctele de la §6 ar trebui să intre acolo.

**Ce propunem să amânăm până după un răspuns de la Global:** Commercial (#26a, #26b, #25, #25a, #25b),
Research (#27–#30), cea mai mare parte din Data (#19, #19a, #20, #20a, #22–#24), #34a (100 de scenarii noi),
#32/#32a/#32b, #18/#18a–c, #35a, #36/#36a. Nu sunt greșite; sunt munca de după un client care dă date și
cerințe reale.

## 5. Rezultate pe model (Mac, promptul final, data/seed)

| | Înainte de ștergerea regulilor | Acum |
|---|---|---|
| Verificările din plan, scenariile, continuările | 171 / 176 | 176 / 176 |
| Catalog | 88 / 90 | 89 / 90 (98,9%) |
| L6 | 16 / 16 | 15 / 16 |

Răspunsuri greșite cunoscute:
- „Who faced Albert NBN on Testul Poligraf?” dă pe cineva care doar a apărut cu el (în română refuză corect).
- „cine a produs videoclipul?” pentru „Doar vina ta” dă listă goală în loc de refuz.
- „Ce interpreți din grup au experiență în campanii telecom?” pierde filtrul de interpreți.

De reparat cu exemple în prompt, nu cu reguli noi.

## 6. Ce a rămas până la prezentare (în ordine)

1. **Bază Neon nouă** din seed-ul de pe v2 (`db:push`, `db:seed`); `DATABASE_URL` schimbat local și în
   secretul Worker-ului. Cea veche rămâne backup; Proposals rămân în ea. (Sergiu)
2. **Pe v2 final:** typecheck, lint, test, build. `catalogueReport` a picat o dată după merge și a trecut la
   rularea următoare; cauza nu e găsită.
3. **Pe Mac, cu promptul final:** cele 121 din 158 de formulări prinse de regulile vechi și cele 202 din
   teste, care n-au fost rulate după ștergere, plus regresia #6b. Reparat orice răspuns greșit spus cu
   încredere, inclusiv cele trei de la §5.
4. **Regula 17:** RAM e verificat pentru promptul de pe v2 și pentru producție; SSD nu. (Sergiu)
5. **OK pe `product.md`**, apoi deploy din v2 cu baza nouă și merge în `main`. (Sergiu)
6. Înghețare cu 2 zile înainte de întâlnire (fără importuri, fără schimbări de prompt); filmarea celor 4
   scenarii ca rezervă dacă pică Mac-ul; în ziua demo-ului, `prepare` până la `ready`.

Ce nu rezolvă v2: continuările scrise despre ce e pe ecran („schimbă-l pe al doilea”) primesc o clarificare;
ordinea internă rămâne pe scor; discografiile sunt subțiri (INNA 9, Delia 5); Pitch-ul e repetitiv; un
singur Mac, fără rezervă reală.

## 7. Decizii deschise

### D9. Câmpurile pe care modelul nu are voie să le scrie (importantă)

**Întrebarea.** `pairHistory` („au cântat împreună, dar n-au fost la același podcast”) și `connectionPreference`
(„prefer chimie demonstrată”) le scrie azi doar serverul, din regulile pe text `interpretPairs.ts` (181 de linii) și
`interpretPreference.ts` (55). Le deschidem modelului sau păstrăm regulile?

**De ce nu o decid eu.** `plan-minim.md` punctul 1 și `ai.md` Job 1 spun că modelul nu le scrie. Sarcina `v2-reguli`
cere să dispară regulile care ocolesc modelul. Nu pot respecta ambele.

**Măsurat** (model cald, `data/seed`, `tools/reguli-baza-3*.json`): fără reguli, modelul dă același rezultat la 8 din 25 de
formulări de perechi și la 2 din 10 de preferință. Restul nu sunt greșeli de înțelegere: nu are câmpul, așa că scrie
altceva („au cântat împreună” devine „au mai lucrat împreună”, „niciodată la același podcast” devine „niciodată la BigBro”).

| | a) Deschidem ambele câmpuri (recomandat) | b) Păstrăm regulile |
|---|---|---|
| Ce se schimbă | câmpurile intră în schema modelului și în prompt, cu exemplu și contraexemplu; regulile se șterg doar dacă formulările trec | nimic |
| Câștig | ~236 de linii mai puțin; merg și formulările pe care regulile nu le prind | niciun risc nou |
| Risc | promptul crește; modelul poate pune preferința unde se cere un filtru | regulile taie bucăți din întrebare: „acum prefer chimie demonstrată” adaugă azi perioada decembrie 2026 |

**Niciunul dintre cele 4 scenarii nu depinde de ele.**

**Ce se blochează.** Doar ștergerea celor două fișiere. Restul regulilor dinainte de model sunt deja șterse.

### Celelalte, rămase din `decizii.md`

- **D2, pasul complet.** Scorul a ieșit de pe card, dar ordinea internă rămâne pe el. Deschis: 2–3 argumente din
  credite și o ordine pe criterii publice, câte una pe tip de întrebare, în locul scorului (recomandat), sau
  repararea scorului. Argumentele sunt în `explorare/b-clasament.md`.
- **D3. Modelul din ziua demo-ului.** Mac-ul, cu un furnizor extern ca rezervă (recomandat). Lipsesc furnizorul,
  cheia, cine poate ajunge la Mac și data întâlnirii.
- **D5. Discografiile din demo.** Recomandat: un lot doar pentru artiștii din scenarii (INNA, Delia, Smiley,
  Alex Velea, Connect-R). Lipsește cine adună și verifică creditele.
- **D8.7.** Tipul afișat la BRomania („Regizor”): se corectează în date în „youtuber”? Neconfirmat.
- **D8.8.** „Global Talent United” sau „WBT”: nu schimbăm nimic până nu confirmă cineva de la Global.

### Apărute la verificarea ecranului

Nu țin de prezentare, deci nu le-am atins:
- **Ordinea Engine-ului (D2).** Primele grupuri diferă des printr-un singur membru. La „În ce proiect intră Selly și
  Smiley?”, BT Talks (legătură indirectă) stă deasupra proiectelor unde au colaborări directe cu oamenii din proiect.
- **Tipuri care miră.** Comedieni afișați ca „YouTuber” și titluri fără diacritice. Se corectează în date.
- **Meserii la masculin** („Antonia, Cântăreț”). Genul persoanei nu ajunge la ecran prin `/api/meta`.
- **Ideea doar în „Detalii”.** La „O idee nouă cu…”, ideea scrisă apare după deschiderea cardului. Pe card ar
  însemna câte un apel Pitch pentru fiecare rezultat.
- **Două trimiteri din docs** duc la fișiere care au ieșit din git: `demo-script.md` la `plan-minim.md` și
  `ai.md`, Job 1, la `decizii.md`. D9 e acum aici.

## 8. Unde găsești restul

- `explorare-constatari.md`: sinteza explorării (K1–K9, cele 4 scenarii demo).
- `explorare/a-…` până la `explorare/f-…`: rapoartele celor 6 agenți (înțelegerea întrebărilor, clasament,
  Pitch, date, ecran, operare). Utile când se lucrează pe ranking (B6), Pitch (B7) sau date.
- `plan-backend.md`, `plan-frontend.md`: meniul complet (B1–B9, F1–F9). Pașii amânați explicit: B5/F5
  (operații despre ce e pe ecran), B6 (argumente și ordinea nouă), B7 (Pitch), B1 (suita de intenții),
  B8/F8 (cod vechi), F1 (împărțirea `page.tsx`), B9.4 (rezervă externă pentru model).
- Verificare: `npx tsx pregatire/explorare/tools/trace.ts` urmat de argumente:
  - `"întrebarea 1" "continuare 2"`: ture din aceeași conversație;
  - sau `--file pregatire/explorare/tools/demo-scenarii.json` (format `[["q1","q2"],["altă conversație"]]`);
  - `--no-model`: doar regulile, fără apel la model; fără el cere `.env.local` și promptul cald (regula 17);
  - `--data seed`: date din `data/seed`; implicit citește din Neon și cere `.env.cloud.local`;
  - `--prepare`: încălzește promptul Interpret și iese; `--full`: arată Query-ul complet.

  Fără model și fără Neon: `npx tsx pregatire/explorare/tools/trace.ts --file pregatire/explorare/tools/demo-scenarii.json --no-model --data seed`.
- Tot ce a fost scos din `pregatire/` (ieșiri brute, capturi, briefuri, `plan-minim.md`, `contract.md`,
  `decizii.md`, fișierele de la concurs) e în istoricul git la commit-ul `5003714`.
