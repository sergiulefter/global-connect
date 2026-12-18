# Planul de frontend (sesiunea 3)

Sesiunea 1, 19 dec. 2026, pe `main` la `f772257`. Citește întâi `AGENTS.md`, apoi `pregatire/contract.md`,
`pregatire/explorare-constatari.md` (mai ales K3, K5, K8) și `pregatire/decizii.md` (D1, D2, D6, D7, D8).
Detalii: `pregatire/explorare/e-interfata.md` (inventar, jargon cu chei, capturi în `e-capturi/`).

## Ținta

Răspunsul se citește în 3–5 secunde: **cine, de ce, ce urmează**. Restul e la un clic distanță. Aspectul
(consola întunecată, Globul) rămâne.

## Reguli pentru toți pașii

- Docs înainte de cod (`docs/02-ui/**` e al tău), cu acordul omului. Un pas = o ramură și un PR; merge cu acordul omului.
- Ești proprietarul `messages/*.json`, `src/app/app/**`, `src/app/api-client.ts`, `src/components/**`, `src/i18n/**`
  (`contract.md` §1). Nu schimba `src/shared/`.
- Lucrezi în worktree-ul tău (pasul 0 din `plan-backend.md`), pe portul 3001. Un push pe `main` ajunge în producție.
- Până când serverul produce formele noi, testezi cu `src/shared/contractExamples.ts` (pasul B1). Componentele
  acceptă lipsa câmpurilor noi și cad pe ce e azi.
- Pentru capturi folosește `npm run dev:cloud` (date Neon, doar citire). Nu crea propuneri în Edit. Oprește doar
  serverul pornit de tine.
- **Gata pentru orice pas:** typecheck, lint, teste; ambele limbi; 1440, 1024 și 375 px fără derulare
  orizontală; tastatură; „reduce motion” oprește animațiile.

**Mărimi** (ore de sesiune de agent, estimate): mic ~1 h, mediu ~2–3 h, mare ~4 h+.

| Pas | Ce | Mărime | Depinde de | Cauza |
|---|---|---|---|---|
| F1 | `page.tsx` împărțit, fără schimbări vizibile | mediu | – | K8 |
| F2 | Limbajul și antetul de o propoziție | mediu | F1, B1, D6 | K3, K8 |
| F3 | Cardul minim și listele | mare | F1, B1 (date reale: B6) | K4, K8 |
| F4 | Refuzul și clarificarea în conversație | mic | F1, F2, B1; **merge înainte de B4** | K5 |
| F5 | Ecranul trimis, selecția explicită, evaluarea | mediu | **D1**, B5 | K1 |
| F6 | Globul se mișcă și arată răspunsul | mediu | F1 | K8 |
| F7 | Modul cu chat pe tot ecranul | mediu | F3, F6, D7 | – |
| F8 | Curățarea și landing-ul | mediu | F3, F5; **D2** pentru scor | K4 |
| F9 | Modelul, telefonul, modul de prezentare | mic | F1, B1; **merge înainte de B9** | K9 |

**Ordinea:** F1 → F2 → F4 → F3 → F9 → F6 → F5 (când B5 e gata) → F8 → F7.
**Dacă timpul nu ajunge**, se taie în ordinea: F7, apoi partea de scor și landing din F8. F1–F5 și F9 sunt
obligatorii pentru scenariile de demo.

---

## F1. `page.tsx` împărțit

Azi: 1.055 de linii, toată starea într-un component. Fără schimbări de comportament sau de text:
- `useAsk.ts`: întrebarea, `interpret`, starea, erorile (`page.tsx:407-469`).
- `useAnswer.ts`: rularea Query-ului, `verified`, reluarea.
- `AnswerHeader.tsx`: titlul și chip-urile (`page.tsx:700-778`).
- `AnswerBody.tsx`: ramurile pe tip de răspuns (`page.tsx:779-818`), un component pe ramură.

**Gata înseamnă:** `page.tsx` sub ~400 de linii; capturile la 1440 și 375 px sunt la fel ca înainte; testele existente trec.

## F2. Limbajul și antetul de o propoziție

**Docs:** `design-system.md` (contradicțiile D6.1–D6.3), `ask.md` „Answer line” și „Filter Chips”, `i18n.md` (cuvintele noi).

1. `src/i18n/describe.ts` (nou): `describeQuery(query, names, t)` → o propoziție despre ce s-a înțeles. Exemple:
   - „Persoane pentru INNA, pentru o piesă, cu care nu a mai lucrat”
   - „Ce au făcut împreună Smiley și Alex Velea”
   - „Invitați la Testul Poligraf de cel puțin 2 ori”
   - „Echipe de 3 pentru o serie video, gen comedie, pe YouTube”
   Funcție pură, testată pe Query-urile din `src/shared/contractExamples.ts`. Se folosește în antet, în turele vechi și pe
   butoanele din F4. E singura linie care arată omului dacă aplicația l-a înțeles (K3).
2. Sub ea, când e cazul: „Nu am putut filtra după «vară».” (`notApplied`) și notițele pentru nume necunoscut.
3. Chip-uri: doar ce nu încape în propoziție, cel mult 2, apoi „Filtre aplicate (n)” care deschide panoul.
   Dispare chip-ul de punct de plecare când Select-ul din Header îl arată.
4. Dispar: „Versiunea datelor”, „Profil de punctaj”, „Obiectiv”, „Căutare din filtre”, „Filtre modificate”.
   „Date actualizate la {data}” rămâne discret în „Detalii”.
5. Textele: aplică tabelul din `e-interfata.md` §2 (cheie → text nou), pe ambele limbi. Excepții: rândurile despre scor rămân
   până la F8; „Gen” = „Gen muzical” la genuri („Gen artistic” dacă e și comedie: verifică în listă) și „Femeie / bărbat” la gen.
6. Ecranul de start: `chat.counts` fără branduri (`e-interfata.md` §2), altfel după B2 scrie „0 branduri”.
7. Deasupra listelor: „Catalogul e parțial…” (`answer.partial`) și, la listele clasate fără perioadă, `answer.availability`,
   pe un singur rând discret.
8. Un test nou: nicio valoare din `messages/` nu conține „Talent”, „segment”, „reach”, „punctaj”, „Anchor” sau „Query” (listă de
   excepții pentru numele proprii, Edit și landing; până la F8 și cheile de scor: `filters.profile`, `reason.*`, `risk.reach_gap`).

**Gata înseamnă:** primul rezultat începe sub 25% din înălțime la 1440 px și sub 30% la 375 px (azi ~44% și ~55%, măsurat în
`e-interfata.md`); fiecare Query din suita B1 are o propoziție corectă în ambele limbi.

## F3. Cardul minim și listele

**Docs:** `ask.md` „Opportunity Card”, `card-detail.md` (blocurile 2, 5–10), `design-system.md` (componentele).

Ce apare pe fiecare tip: `contract.md` §6. Reguli:
1. Cardul clasat: numele, tipul, 2–3 argumente, „Detalii”, „Alege”. Toate cardurile au aceeași mărime; fără „Locul 1”,
   fără „De ce primul”, fără „?N”, fără onorariu. Urmăritorii apar ca text mic, nu la producători și regizori (D8.7).
2. Deasupra listei: „Ordonate după: emisiuni la care au fost invitați, apoi legătura cu gazda” (`order`).
   La locurile dintr-un episod: „format al emisiunii, estimat” (`card.seatsEstimated`, D4.2).
3. Propozițiile argumentelor: `src/i18n/arguments.ts` (nou), un rând pe cod. Titlul proiectului și data sunt
   mereu în propoziție, cu link la sursă în „Detalii”. Exemple:
   - `guest_shows`: „Invitat în 5 episoade la 3 emisiuni, ultima dată la DA BRAVO! (nov. 2026)”
   - `worked_together`: „A lucrat cu Smiley de 4 ori, ultima dată la „Vacanță all inclusive” (nov. 2026)”
   - `same_bill`: „Pe același afiș cu INNA la Beach, Please! 2025 (nu e o colaborare)”
   - `no_link`: „Nicio legătură documentată cu INNA”
4. Lista factuală: numărul, ultimul credit, „+2 alte apariții” care se desfac. Ordinea vine de la server.
5. „Detalii”: argumentele, linia de metrou (rămâne cum e), creditele relevante, Pitch-ul, profilul public, ce nu știm. Blocul
   scorului apare doar dacă D2 = A. Rândurile „Nu face parte din această întrebare” dispar.
6. Pitch-ul: textul, 2 butoane („Altă idee”, „Mai îndrăzneț”), caseta de revizie. „Într-un format existent” doar când există un
   format potrivit (D8.5). Notele stau sub un „i”. La „Altă idee” trimite `revise.shownTitles`,
   titlurile deja arătate pe acest card.
7. Dacă lipsesc `arguments` (server vechi), cardul arată azi „Reasons” convertite în propoziții, fără puncte.

**Gata înseamnă:** scenariile 1, 2 și 4 se citesc fără niciun termen din glosar; cinci persoane care nu cunosc aplicația spun în
5 secunde cine e propus și de ce (testul îl face omul); la 375 px primul card se vede întreg.

## F4. Refuzul și clarificarea în conversație

**Docs:** `ask.md` „On `out_of_scope`…”.

1. `src/components/Reply.tsx` (nou): întrebarea omului, apoi motivul (o propoziție), apoi cel mult 3 butoane, cu textul din
   `describeQuery`. Butonul rulează Query-ul direct, fără model.
2. Refuzul și clarificarea sunt ture în conversație (`conversation-state.ts`: un tip nou de tură, salvat în sesiune).
   Căutarea anterioară rămâne activă și vizibilă deasupra.
3. Caseta se golește după un refuz. La o eroare, textul rămâne. Cât serverul trimite doar `out_of_scope`, fără
   butoane, motivul vechi se arată cu cheile `warnings.*`, tot ca tură.
4. Dispar `warnings.outOfScopePrevious`, exemplul fix și `chat.clarify`.
5. „Pauza” (`unverified`): butonul „Caută fără asta” scoate criteriul și rulează din nou.

**Gata înseamnă:** „cât costă INNA”, „fă-mi un plan de campanie”, „Am nevoie de cineva pentru o campanie” și „ce poți să
faci?” apar în conversație, cu motivul potrivit și butoane care dau rezultate.

## F5. Ecranul trimis, selecția explicită, evaluarea (D1)

**Docs:** `ask.md` „Following up on a result” și rândurile 180–181 (textul e convenit la B5).

1. `api-client.ts`: `interpret(text, language, current, screen)`; `screen` se construiește după regulile din `contract.md` §2.
2. „Detalii” nu mai selectează: `openDetail` nu mai setează `pinnedId` (`page.tsx:266-267`); `openId` și `selected` sunt stări separate.
3. `kind: "show"`: `select`, `compare`, `revise` (deschide cardul, pune cererea în Pitch). Fiecare lasă o tură
   scurtă în conversație („Ai ales pe Micutzu”).
4. Bara de selecție, când ceva e ales: „Ce facem cu {nume}?” → „Propune o idee”, „Schimbă pe cineva”, „Se potrivesc?”, „Proiecte”.
5. `Evaluation.tsx` (nou), pentru `evaluation`: o secțiune pe pereche, cu `ProjectFactList`, și un argument pe persoană. Fără verdict.
6. Când răspunsul serverului e verificat pe scenariul 3, șterge `followUp.ts` și apelul din `submitQuestion` (după ce B5
   l-a scos din `trace.ts`); butoanele rămân
   pe `src/shared/selection.ts`. Indiciul din Composer: „Poți scrie: schimbă al doilea nume și păstrează restul”.

**Gata înseamnă:** scenariul 3 merge întreg, scris și din butoane, cu același rezultat; deschiderea „Detalii” nu schimbă ce
înseamnă „al doilea” sau „cei doi”.

## F6. Globul se mișcă și arată răspunsul

**Docs:** `disc.md`, `design-system.md` „Effects” (efectele noi și sensul lor).

Piesele există: `diveTo`, `glow`, `named` (`LandingGlobe.tsx`, `globe-camera.ts`). De adus în `Globe.tsx`:
1. **Repaus** (Explore): rotire lentă până când omul atinge Globul; apoi se oprește până la o conversație nouă. Condiția din
   `globe-camera.ts:73` nu mai depinde doar de `decorative`.
2. **Așteptare:** la o continuare, se aprind legăturile persoanei sau ale proiectului de pe ecran (`glow`). La o întrebare
   nouă, aplicația nu știe încă despre cine e vorba: rotire lentă și progresul din Composer, fără legături false.
3. **Răspuns:** camera se apropie de persoanele de pe primele 3 carduri (`diveTo`), cu numele lor. La liste factuale și la
   fapte despre doi oameni se evidențiază persoanele din listă și proiectele lor comune (azi Globul nu se schimbă).
4. Etichete fără „01 / 02 / 03” la echipe: doar numele.
5. Un efect nu pornește dacă altul e în curs; „reduce motion” sare direct la starea finală.

**Gata înseamnă:** pe scenariul 1, la „Ce au făcut împreună Smiley și Alex Velea?” se văd cei doi și proiectele comune
aprinse; pe laptopul de demo, în Chrome, rotirea ține cel puțin 50 de cadre pe secundă (panoul Performance).

## F7. Modul cu chat pe tot ecranul (D7)

**Docs:** `design-system.md` „Layout”, `ask.md` „Layout”, `disc.md`.

1. Un buton în antetul conversației comută între „Glob lângă” (azi) și „Conversație pe tot ecranul”. Alegerea se ține în `localStorage`.
   Se aplică de la 1024 px; sub 1024 px conversația e deja pe tot ecranul.
2. Conversația: o coloană de ~720 px, pe fundal opac (`stage`, ~92%), **fără** blur. Globul umple ecranul în spate, mutat spre
   dreapta, estompat cu `explore-mask`, în rotire lentă, fără controale și fără clic (`decorative`).
3. „Detalii” se deschide în `Panel` din dreapta, ca sub 1024 px; când e deschis, Globul arată calea.
4. Contrastul textului minimum 4,5:1, măsurat pe cel mai luminos punct al Globului.

**Gata înseamnă:** cele 4 scenarii merg în ambele moduri; minimum 50 de cadre pe secundă pe laptopul de demo. Dacă nu, Globul
din fundal stă pe loc în acest mod.

## F8. Curățarea și landing-ul

1. **Dacă D2 = B**, după ce B6 e în `main`: șterge `ScoreMark.tsx`, `compare.ts`, `FirstCardSurface.tsx`, `CheckLine`, tabelul de puncte din
   `Comparison` (devine comparația argumentelor), propozițiile de Reasons și Risks din `src/i18n/sentences.ts`, filtrele „Profil de
   punctaj”, „Obiectiv” și „Legături” din `FiltersPanel.tsx`, împreună cu chip-urile lor. Nimic din interfață nu mai citește `score`,
   `reasons`, `risks`, `unknowns`, `profile`, `goal`, `connectionPreference`. Anunță sesiunea de backend: B8 poate începe.
2. Filtrul pentru Brand dispare când `/api/meta` nu are branduri.
3. **Landing:** `landing-snapshot.json`, `LandingDetails.tsx`, `LandingPanels.tsx` au scoruri, branduri și proiecte inventate. Exemplul rămâne
   static, dar cu argumente în loc de scor și fără valorile golite la B2. `landing.close.data` își pierde propoziția despre branduri.
   Regula e fixată în `stack.md` „Landing story”: textul nou îl scrie backend-ul, cere-l înainte.
4. `i18n.test.ts` cere azi `reason.*`, `enum.goal.*` și `risk.reach_gap`: schimbă-l în același pas. `differingFits` din `compare.ts`
   nu ține de scor (`CardDetail.tsx`, `OpportunityCard.tsx`): mută-l, dacă mai e folosit.
5. Cheile nefolosite din `messages/` se șterg; un script listează cheile fără nicio folosire în `src/`.

## F9. Modelul, telefonul, modul de prezentare

1. `src/app/app/layout.tsx` citește răspunsul de la `/api/ai/prepare`. Cât e `preparing`, Composer-ul arată „Modelul se pregătește…”; o
   întrebare trimisă atunci așteaptă și pornește singură la `ready`, cel mult 90 s. La fel la un răspuns `ai_warming`,
   cod definit la B1 și trimis abia de la B9. `i18n.test.ts` primește codul în `ERROR_CODES`.
2. Cererea spre `interpret` se poate anula (Escape sau butonul de oprire) și se oprește când pornești alta.
3. Modul de prezentare, `/app?prezentare=1`: ascunde comutatorul AI, Local / LLM și numărul de propuneri. Comutarea pe rezervă rămâne în meniu.
4. Telefon: „Căutare” devine „Pornește de la…”; filtrul „Perioadă” urcă primul în panou.

**Gata înseamnă:** cu un server care răspunde `preparing` 30 s, întrebarea pleacă singură și răspunsul apare; scenariile de demo merg la 375 px.

---

## Chei noi în `messages/`

Textele în română sunt propuneri, în ton cu restul aplicației. Textele în engleză le scrii tu, cu aceleași chei.

| Cheie | Română |
|---|---|
| `answer.notApplied` | Nu am putut filtra după „{text}”. |
| `answer.filters` | Filtre aplicate ({n}) |
| `answer.partial` | Catalogul e parțial: doar creditele cu sursă publică. |
| `answer.availability` | Disponibilitatea nu e verificată. Alege o perioadă. |
| `card.seatsEstimated` | format al emisiunii, estimat |
| `order.open_role` | un rol liber potrivit |
| `order.label` | Ordonate după: {list} |
| `order.distinct_shows` | emisiuni la care au fost invitați |
| `order.host_link` | legătura cu gazda |
| `order.last_appearance` / `order.last_credit` | ultima apariție / ultimul proiect |
| `order.genre_songs` / `order.music_partners` / `order.shared_producers` | piese în același gen / colaborări muzicale / producători comuni |
| `order.pairs_worked` / `order.pairs_new` | cât au lucrat împreună / cât de puțin au lucrat împreună |
| `order.format_experience` / `order.type_credits` / `order.credit_count` / `order.name` | experiență în format / proiecte de acest tip / numărul de proiecte / nume |
| `argument.<cod>` | câte una pentru fiecare cod din `contract.md` §4; exemple la F3 |
| `refusal.price` | Nu am onorarii în date. Îți pot arăta cu cine a lucrat și ce a făcut. |
| `refusal.popularity` | Nu fac topuri de popularitate. Pot compara ce au făcut. |
| `refusal.plan` | Nu scriu planuri de campanie. Pot găsi oamenii potriviți pentru ea. |
| `refusal.chat` | Te ajut să găsești oameni, colaborări și idei din universul Global. De exemplu: |
| `refusal.missing_credits` | Creditele publice nu spun cine a făcut asta. Știu ce urmează: |
| `refusal.missing_episode` | Nu am episodul acesta în catalog. |
| `refusal.feasibility` | Nu știu tarifele sau programul nimănui. Le poți adăuga în Editează. |
| `refusal.capacity` | Episodul are mai puține locuri de invitați. Încearcă un grup mai mic: |
| `refusal.pair_history` | Datele nu spun cine pe cine a invitat. Știu ce au făcut împreună: |
| `refusal.unknown_person` | Nu am găsit pe „{name}” în catalog. |
| `refusal.unsupported` | Asta nu pot face încă. |
| `clarify.ambiguous_name` | La care „{name}” te gândești? |
| `clarify.campaign_brief` | Pentru ce public sau pe ce platformă? Cu un brand cunoscut sau un buget pot căuta mai precis. |
| `clarify.which_result` | Alege întâi un rezultat din listă, apoi spune-mi ce să schimb. |
| `clarify.unclear` | Nu am înțeles. Te referi la una dintre acestea? |
| `evaluation.title` | Ce arată datele despre {names} |
| `pause.without` | Caută fără asta |
| `model.warming` / `errors.ai_warming` | Modelul se pregătește… / Modelul se pregătește. Întrebarea pornește singură. |
| `layout.focus` / `layout.split` | Conversație pe tot ecranul / Globul lângă conversație |

**Chei care dispar** (F2: primele; F8: restul): `results.dataVersion`, `history.resolved`, `chat.filters`, `chat.changed`, `chat.clarify`,
`warnings.outOfScopePrevious`, `warnings.<motive>` înlocuite de `refusal.*`; apoi `card.rank`, `card.edge`, `card.strength`, `card.equal`,
`card.whyScore`, `card.points`, `card.unknownCount`, `card.moreRisks`, `reason.*`, `risk.reach_gap`, `history.baseline/music/entertainment/marketing/auto`, `preference.*`,
`filters.profile`, `filters.goal`, `filters.connectionPreference`, `enum.goal.*`.
