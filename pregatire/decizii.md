# Decizii pentru om

Sesiunea 1 (explorare), 18–19 dec. 2026. Fiecare decizie se poate citi fără restul conversației.
Dovezile trimit la `pregatire/explorare-constatari.md` (K1–K9) și la rapoartele din
`pregatire/explorare/`. Unde scrie **„Importantă”**, du decizia și la agentul de coordonare pentru o
a doua opinie înainte s-o aprobi (predare §13).

Sesiunile 2 și 3 nu așteaptă răspunsurile: fiecare plan spune ce pași depind de ce decizie și ce se
poate face până atunci.

| Decizie | Importantă? | Recomandarea | Ce blochează |
|---|---|---|---|
| D1. Cum înțelege aplicația cererea | **da** | o cerere dintr-o listă închisă de forme (b) | partea de ecran din B1; B5, B8, F5 |
| D2. Scor sau argumente din credite | **da** | argumente din credite (B) | scoaterea scorului (B8, F8) și ordinea nouă (B6) |
| D3. Ce model rulează în demo | nu | Mac-ul, cu un furnizor extern repetat ca rezervă | B9 parțial |
| D4. Cum golim valorile inventate | schimbă `product.md` | tot, inclusiv campaniile fictive de pe artiști reali | B2 |
| D5. Completăm discografiile din demo | **da** (excepție de la predare §10) | doar artiștii din scenarii | lotul de date |
| D6. Docs care se contrazic | schimbă `AGENTS.md` | vezi lista | textele de docs din F3, F5 |
| D7. Modul cu chat pe tot ecranul | nu | întâi animațiile în layout-ul actual, apoi modul nou | F7 |
| D8. Întrebări mici | nu | vezi lista | nimic |
| D9. Câmpurile pe care modelul nu are voie să le scrie | **da** | le deschidem modelului (a) | ștergerea `interpretPairs.ts` și `interpretPreference.ts` |

**Costurile** sunt în ore de sesiune de agent, fără așteptarea aprobărilor tale și fără pauzele de
limită de utilizare. Sunt estimări, nu măsurători.

---

## D1. Cum înțelege aplicația ce vrea omul — Importantă

**Întrebarea.** Păstrăm „Interpret întoarce un singur Query” (`docs/00-product/product.md` §5,
`docs/01-architecture/ai.md` Job 1) sau îl lăsăm să întoarcă o *cerere* dintr-o listă mică de forme?

**De ce contează.** E cauza K1, cea cu cel mai mare impact: 31 din 78 de întrebări firești au dat
un răspuns greșit sau un refuz. Modelul înțelege bine unde are o formă (15 din 15 casting-uri cu
Anchor corect), dar nu are voie să scrie faptele despre doi oameni (`interpret.ts:35`) și nu știe ce
e pe ecran. Pe fiecare gol s-au pus reguli pe fraze, în trei straturi (~1.245 de linii), care nu
converg.

**Variantele.**

| | a) Pas de clasificare, apoi un prompt pe tip | b) O singură cerere dintr-o listă de forme (recomandat) | c) Reguli mai tolerante |
|---|---|---|---|
| Ce face | apel 1 alege tipul, apel 2 completează un prompt dedicat | un apel; modelul scrie `{"kind": ...}`: căutare (Query-ul de azi, cu câmpurile ascunse permise), fapte despre unul sau doi oameni, operație pe ecran, refuz cu alternativă, clarificare; serverul execută determinist | păstrăm forma; regex-urile eșuate trimit la model, verificările se relaxează |
| Cost | ~10–14 ore | ~8–12 ore, în 3 pași care se pot opri oricând | ~4–5 ore |
| Risc | 1 + ~6 prompturi de ținut calde pe Mac; erorile de clasificare se compun | promptul se rescrie și se re-încălzește (regula 17); modelul poate alege forma greșită, dar alegerea e vizibilă („Am înțeles: …”) | scenariile de demo rămân pe regex; A1, A3, A8 nerezolvate |
| Ce câștigă omul | același lucru ca b, mai lent | „ce au făcut A și B”, „păstrează-l pe al doilea”, „se potrivesc împreună?”, „de ce ăștia trei?” merg pe orice formulare | refuzuri mai puține, aceleași goluri |
| Cod șters | ~800 de linii | ~1.000–1.200 de linii și ~150 de teste pe fraze | ~300 de linii |

**E tool calling?** Nu în sensul din `AGENTS.md` regula 8 și `product.md` §8: modelul scrie un singur
obiect JSON, nu vede niciun rezultat, nu are buclă, nu alege Talente. Se schimbă însă formularea
din `product.md` §5 („Interpret: question → One Query”) și `ai.md` Job 1, deci e o schimbare de
principiu care cere acordul tău. `product.md` §8 („a free chat about the results”) rămâne respectat:
operațiile pe ecran selectează, înlocuiesc sau explică din Reasons, fără text liber al modelului.

**Ce se trimite în plus la model.** O descriere compactă a ecranului (ordinea cardurilor cu numele,
cardul selectat, tipul rezultatului), ~200–400 de tokeni în mesajul utilizatorului, deci prefixul
cald de pe Mac nu se schimbă. `docs/02-ui/screens/ask.md:74` interzice doar transcriptul și notițele
private, dar `ask.md:181` spune explicit „Interpret receives only the current Query and new text”, iar
`ask.md:180` cere ca selecția și înlocuirea să se facă local. Aceste două rânduri se schimbă odată cu
decizia. Clientul trimite doar id-uri, deci notițele private nu pot ajunge la model.

**Dovezi.** K1, K2 în constatări; `pregatire/explorare/a-intelegere.md` A1–A16, inventarul regulilor
și „Variante de arhitectură”. Reproduse: `tools/out-sinteza.txt`, `tools/out-sinteza-mira.txt`.

**Recomandarea mea:** b), în trei pași:
1. **Pasul 1, fără schimbare de principiu (~3–4 ore, poate începe imediat; B3 în plan):** modelul poate scrie
   `projectFacts`, `pairHistory` și un câmp nou `notApplied`; prescurtarea
   `excludeGenreIds` se acceptă; ies regulile care strică răspunsuri corecte (ramurile de nume din
   `checkScope`, lista din `normalizeCasting`, `groupCountProblems`); o lună fără an = următoarea.
2. **Pasul 2 (~3–4 ore, cere acordul pe §5 și pe `ask.md:180-181`; B5 în plan):** ecranul în mesaj și
   operațiile pe ecran.
3. **Pasul 3 (~2–4 ore; B8 în plan):** ștergerea regulilor pe fraze, fiecare doar după ce o suită „aceeași
   intenție, 5 formulări” trece pe model.

**Ce se blochează până la decizie.** Partea `screen` și `show` din B1, apoi B5 și B8, iar în frontend F5. Restul
lui B1, B3 și B4 nu depind de ea. Ideal decizi înainte de B1, ca forma să se schimbe o singură dată.

---

## D2. Scorul 0–100: îl reparăm sau îl înlocuim cu argumente din credite — Importantă

**Întrebarea.** Păstrăm Opportunity Score ca element principal al cardului sau prezentăm „candidați
eligibili, fiecare cu 2–3 argumente din credite”, cu criteriul de ordine scris deasupra listei?

**De ce contează.** Cauza K4: egalitate pe locul 1 în 53 din 118 căutări pornite de la o persoană,
19 puncte din 100 identice la toți, 61% din diferențe vin din etichete puse de mână, colaborarea
directă primește mai puțin decât un prieten comun (Discovery implicit), `reach_gap` pe 10 din 10
carduri la INNA. Un om de la Global nu poate apăra „83” într-o ședință.

**Variantele.**

| | A) Repari scorul | B) Argumente din credite (recomandat) |
|---|---|---|
| Ce se schimbă | „nu se aplică” = 0 și ascuns; legătura implicită = proven sau scoasă; genul identic nu mai e penalizat; `reach_gap` scos; egalitățile explicate | eligibilitatea rămâne exact cea de azi; în locul scorului, 2–3 fapte din credite pe card și o ordine lexicografică pe criterii publice, câte una pe tip de întrebare |
| Cost | ~3–4 ore (`engine.md` pasul 4, 3 worked examples, ~1.500 de linii de teste) | ~6–9 ore cu docs, UI și teste; modulul de argumente ~300–400 de linii pe structurile existente |
| Ce rămâne prost | un număr din 12 segmente și ~3 etichete pe Talent; egalitățile scad, nu dispar; „66” la o pereche aleasă tot nu înseamnă nimic | Talentele cu puține credite (26 din 118 au ≤ 2) au carduri sărace, iar asta arată onest unde lipsesc date |
| Cod șters | puțin | `values.ts`, `profiles.ts`, `fraction.ts`, `scorePerson.ts`, `scoreGroup.ts`, `scoreProjectGroup.ts`, `compare.ts`, `ScoreMark.tsx`: ~1.300 de linii |

**Dovezi.** K4; `pregatire/explorare/b-clasament.md` B1–B13 și §6. Prototip rulat personal:
`npx tsx pregatire/explorare/tools/b-argumente.ts` (un singur nr. 1 în 3 din 3 întrebări tipice;
exemple: „Alina Eremia: 7 piese pop/dance ca artist, ultima mar. 2026; producători comuni cu INNA:
Marcel Botezan, Sebastian Barac, SICKOTOY”; „Bordea + Tănase + Micutzu: toate 3 perechile au lucrat
împreună, Bordea–Micutzu ×12”).

**Recomandarea mea:** B. Se potrivește exact cu viziunea din predare §4 („fiecare propunere vine cu
dovezi din credite reale”) și elimină în același timp egalitățile false, „Din casă” ca motiv,
`reach_gap` și penalizarea colaborărilor. Schimbă `glossary.md` (Opportunity Score),
`product.md` F4/F5, `engine.md` pașii 4–6, `ask.md` (cardul), `card-detail.md` (blocurile 2 și 5), `stack.md`
(„Landing story”) și `AGENTS.md` regula 8 (numește Opportunity Score).

**Sub-decizii (le poți lua odată cu D2):**
1. Un episod de podcast cu gazdă și invitat înseamnă „au lucrat împreună”? Recomand da, dar cardul
   spune tipul („au fost împreună în DA BRAVO! #97”).
2. O colaborare anterioară e plus sau minus? Recomand neutru, afișată ca fapt; ordinea se schimbă
   doar la cerere („oameni noi” sau „care s-au dovedit”).
3. „O piesă cu INNA”: artiști, producători sau ambele? Recomand artiști implicit, producătorii la cerere.
4. La „de mai multe ori”, lista factuală se ordonează după numărul de apariții? Recomand da.

**Ce se blochează până la decizie.** Ordinea nouă (partea a doua din B6) și scoaterea scorului (B8, F8).
Argumentele pe card (prima parte din B6, F3) sunt bune în ambele variante, deci se fac oricum.

---

## D3. Ce model rulează în ziua demo-ului

**Întrebarea.** Mac-ul de acasă, un furnizor extern sau Mac-ul cu rezervă?

**Ce am găsit** (K9, `pregatire/explorare/f-operare.md`):
- Totul trece printr-un singur Mac de acasă, prin Tailscale Funnel. Dacă pică, rămân doar filtrele.
- Rezerva actuală nu e reală: adresa „hosted” de pe laptop e un proxy prin CLI, 10–50 s pe apel și
  oprit acum. Parola `HOSTED_ACCESS_PASSWORD` lipsește din `.env.local`.
- Niciun model extern n-a fost încercat pe întrebările noastre. Promptul Interpret are ~19.500 de
  tokeni, deci contează dacă furnizorul ține promptul în cache.
- Codul suportă deja un furnizor extern compatibil OpenAI (`HOSTED_*`, `modelClient.ts`).

| | a) Doar Mac-ul | b) Mac-ul, cu rezervă externă (recomandat) | c) Furnizor extern ca principal |
|---|---|---|---|
| Cost | 0 | o cheie plătită și o rulare a scenariilor (~2 ore) | la fel, plus reglarea promptului pe alt model |
| Risc | netul de acasă, curentul sau repornirea opresc demo-ul | rezerva poate da alte răspunsuri; de aceea se repetă scenariile și pe ea | se pierde argumentul „datele rămân în casă” din `demo-script.md` |
| Efect pentru public | ce merge azi | la o cădere, comuți din Header și continui | viteză necunoscută până măsurăm |

**Recomandarea mea:** b), de pe aplicația publică, nu de pe laptop. În plus:
1. Cineva poate ajunge la Mac în ziua demo-ului; repornire automată, fără sleep.
2. Cu 30 de minute înainte: `POST /api/ai/prepare` până la `ready`, apoi cele 4 scenarii o dată.
3. O filmare a celor 4 scenarii, ca ultimă rezervă.

**Ce îmi trebuie de la tine:** furnizorul și bugetul cheii, cine stă lângă Mac, data întâlnirii.
**Ce se blochează:** doar partea de rezervă din B9. Restul pasului nu depinde de decizie.

---

## D4. Golirea valorilor inventate: ce anume și cum

**Întrebarea.** Echipa a decis golirea (predare §5.2). Rămân de decis întinderea și metoda.

**Ce am găsit** (K6, `pregatire/explorare/d-date.md`):
- Fees, bugetele, calendarul și exclusivitățile **nu intră în scor**: golirea lor scoate doar riscurile
  și ascunderile, fără să schimbe clasamentele.
- Cele 10 campanii fictive au fiecare un **artist real creditat** (verificat: INNA, Smiley). În fața
  celor de la Global, aplicația ar arăta ca fapt o colaborare care n-a existat.
- Brandurile se pot șterge doar împreună cu `brandCategories`, altfel `loadDataset` refuză
  (Graph rule 1) și pică 55 de suite. `AGENTS.md` regula 12 spune „Brands are fictional”: se reformulează. Cu tot golit pică 60 de teste în 25 de fișiere. Promptul
  Interpret se schimbă, deci se re-încălzește pe Mac.

**Recomandarea mea:**
1. Se golesc: Fees, bugetele, cele 5 indisponibilități, cele 4 exclusivități, cele 5 proiecte propuse,
   cele 10 branduri **cu categoriile lor și cu campaniile și creditele de pe Talentele reale**.
   Câmpurile și codul rămân (Edit le poate completa în demo cu date date de Global).
2. **Open Roles** la Testul Poligraf, BigBro Podcast și A fost o Glumă rămân, etichetate pe ecran
   „format al emisiunii, estimat”, pentru că sunt singurele care permit „doi invitați în același
   episod”. Celelalte se scot.
3. **Brandul ca punct de plecare** se ascunde din selectorul de Anchor și din prompt până există
   campanii reale.
4. „Am nevoie de cineva pentru o campanie” nu mai are campanii pe care să se sprijine: răspunsul
   onest e o clarificare („Spune-mi brandul, publicul sau platforma”), nu o listă ordonată după reach.
5. Ordinea: docs (`dataset-template.md`, `product.md` principiul 7) → seed și teste → Neon, cu backup.
6. **Scrierea în Neon cere o unealtă nouă.** `db:import` adaugă rânduri, dar refuză orice corecție sau
   ștergere (`src/server/db/import.ts`, `reconcile` → `blocked`), iar `db:reset` refuză Neon. Recomand o
   opțiune nouă la `db:import`, `--corrections --baseline <seed vechi>`: aplică doar diferențele în care
   Neon e identic cu seed-ul vechi, cu previzualizare implicită. Alternativa, o bază Neon nouă încărcată cu
   `db:seed`, dă revenire ușoară, dar pierde istoricul propunerilor. **Rularea cu `--apply` o faci sau o
   aprobi tu**, după backup.

**Ce se blochează.** Nimic din frontend. În backend, pasul de golire așteaptă doar acordul pe docs.

---

## D5. Completăm discografiile artiștilor din demo?

**Întrebarea.** Predarea §10 exclude „loturi de catalog doar pentru acoperire generală”. Scenariile
de demo cer însă date credibile pentru câțiva artiști.

**Ce am găsit.** INNA are 9 credite muzicale (Wikipedia: 49–65 de single-uri), Delia 5, Smiley 3,
Connect-R 2 (verificat personal în `data/seed`). „Delia · Piese (5)” arată ca date incomplete în
fața oamenilor de la Global. Lidia Buble și Vescan lipsesc. 54 din 97 de episoade au titluri brute.

**Variantele.** (a) Nimic, iar aplicația spune pe fiecare listă „catalog parțial, N credite
documentate”. (b) Un lot țintit doar pentru artiștii din cele 3–4 scenarii de demo (D estimează
25–35 de ore-om pentru prioritățile 1 și 2: INNA, Delia, Smiley, Alex Velea, Connect-R întâi),
verificat de cineva care cunoaște creditele. (c) Lot general: exclus de predare.

**Recomandarea mea:** (b), limitat strict la artiștii din scenariile alese, plus normalizarea
titlurilor de la Testul Poligraf și „Official Video” (~41 de titluri). Indiferent de variantă,
eticheta „catalog parțial” rămâne. E o excepție de la predare §10, deci decizia e a ta.

**Ce îmi trebuie de la tine:** cine adună și verifică creditele.
**Ce se blochează.** Doar pasul BD din planul de backend. Fără el, scenariile 1–4 merg, dar listele INNA și Delia arată sărace.

---

## D6. Docs care se contrazic

Regula din `AGENTS.md` §2: când două docs se contrazic, decide omul. Nu am ales eu; mai jos e doar
recomandarea.

| # | Contradicția | Recomandarea |
|---|---|---|
| 1 | `design-system.md:46,179` și `AGENTS.md` regula 11: fără bule, fără conversație care se derulează. `ask.md` și chiar `design-system.md:163` cer o conversație care se derulează; codul arată întrebarea într-un balon | Conversația rămâne. Întrebarea apare ca text simplu, aliniat la dreapta, fără balon; răspunsul rămâne carduri. Se corectează `design-system.md:179` și formularea din `AGENTS.md` |
| 2 | `ask.md` cere „Data version {n}” în răspuns; `design-system.md:47` interzice „development status” | Se scoate de pe ecran |
| 3 | `disc.md` cere Globul în rotire lentă în Explore; `ask.md` îl cere interactiv de la intrare | Ambele: se rotește lent până îl atinge omul |
| 4 | `product.md` F6, `stack.md` și `card-detail.md` cer paginile `/talents/{id}`, `/projects/{id}`, `/brands/{id}`. Nu există în `src/app` | Nu le construim acum. Numele din card pornește o căutare de la acea persoană. Docs le marchează „amânat” |
| 5 | `AGENTS.md` §5 spune că `db:up` verifică Neon; `.env.local` de pe laptop arată spre Docker, cu schema veche | `.env.local` local se îndreaptă spre Neon doar pentru citire prin `npm run dev:cloud`; baza Docker se abandonează |
| 6 | `ai.md:136-138`: cererile pentru o persoană sunt `people`; codul nu recunoaște „cineva” | Se repară codul (B3), docs rămân |

---

## D7. Modul confortabil (chat pe tot ecranul, Globul ca fundal)

**Întrebarea.** Îl facem direct sau întâi animațiile în layout-ul de azi?

**Ce am găsit** (E §5). Azi Globul nu se mișcă deloc în Ask. Animațiile dorite există deja pe landing și
se pot aduce cu cost mic. Modul pe tot ecranul cere a treia stare de layout în `page.tsx` (1.055 de
linii). Nu am putut măsura cât de fluid e un Glob în mișcare sub panouri de sticlă.

**Variantele.** (a) Doar animațiile: rotire lentă, apropiere de persoanele din răspuns, legăturile
aprinse. ~1–2 ore. (b) Plus modul pe tot ecranul: coloană de ~720 px, Globul mare în lateral, estompat,
fără blur peste el. Încă ~3–4 ore. (c) Direct modul pe tot ecranul, fără pasul intermediar.

**Recomandarea mea:** (b), cu modul nou ca ultim pas (F7), după ce cardul minim e gata. Dacă timpul nu
ajunge, modul pe tot ecranul e primul lucru tăiat: nu repară nicio întrebare.

---

## D8. Întrebări mici, cu recomandare

Dacă nu spui altceva, planurile merg pe recomandare.

1. „Doar artiste”: modelul poate scrie filtrul de gen numai când întrebarea îl cere explicit, verificat
   pe cuvinte. **Da.**
2. „Cine e cel mai urmărit?”: reach-ul e public. **Deocamdată refuz cu alternativă**, ca în `product.md`
   („popularity rankings” în afara scopului). O listă după urmăritori se poate adăuga mai târziu.
3. Revizia ideii se poate scrie și în chat, nu doar în caseta din „Detalii”. **Da** (`show: revise`).
4. „Mai amuzant” rămâne valabil pentru următoarele revizii ale aceleiași idei. **Da**, cu o etichetă care se poate scoate.
5. Butonul „Într-un format existent” **apare doar când există un format potrivit**.
6. Greșelile de română din Pitch (~1 text din 5): **întâi etichete de date în română și un prompt mai scurt**,
   apoi o măsurătoare; al doilea apel de corectură sau modelul mare doar dacă rămân greșeli.
7. Tipul afișat la BRomania („Regizor”): **se corectează în date** în „youtuber” după confirmarea ta;
   la producători și regizori urmăritorii **nu se afișează pe card**.
8. „Global Talent United” sau „WBT”: **nu schimbăm nimic** până nu confirmă cineva de la Global.
   Nu am găsit nicio sursă.
9. Scripturile din `pregatire/explorare/tools/` importă cod care va fi șters. **Se exclud din `tsconfig.json` și
   `eslint.config.mjs` la B1 și se șterg la B10**; până atunci `trace.ts` e util ambelor sesiuni.
10. Versiunea pentru demo se îngheață cu 2 zile înainte: fără importuri, fără schimbări de prompt. **Da.**

---

## D9. Câmpurile pe care modelul nu are voie să le scrie — Importantă

Adăugată pe 19 dec. 2026 de sesiunea `v2-reguli` (curățarea regulilor pe text).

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
