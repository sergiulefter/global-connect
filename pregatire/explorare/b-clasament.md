# B. Motorul și clasamentul

Agent B, 18 dec. 2026, `main` la `f772257`, Neon v8. Scripturi: `pregatire/explorare/tools/b-*.ts` (date Neon citite o dată cu `readStore` și puse în cache în scratchpad-ul sesiunii; altă cale cu `B_CACHE`), ieșiri în `tools/b-out-*.txt`.

## 1. Cum se calculează scorul (fapte din cod)

Surse: `src/engine/values.ts`, `profiles.ts`, `scorePerson.ts`, `pairs.ts`, `scoreGroup.ts`,
`scoreProjectGroup.ts`, `order.ts`, `src/components/compare.ts`. Codul respectă `engine.md` pas 4.

Scor = suma a 8 componente; fiecare = `round(max × valoare)`, valoare ∈ [0,1]. **O componentă
„nu se aplică” primește automat 0,5 × max** (nu 0), deci puncte gratuite egale pentru toți.

| Componentă | Max baseline / muzică / entertainment / marketing | Valoarea (people) | Când „nu se aplică” (= 0,5 gratuit) | Sursa datelor |
|---|---|---|---|---|
| audience | 25 / 15 / 20 / **35** | Jaccard pe Audience Segments; goal `balanced` (implicit la Talent Anchor) = 1−\|2J−1\|, `similar` = J, `new` = 1−J | fără Anchor, Anchor Genre, Talent fără segmente | **editorial** (12 segmente, 3 pe Talent în medie) |
| connection | 20 / 15 / 20 / 10 | Auto = Discovery: direct **0,6**, colaborator comun **1,0**, nimic 0,2 | Team gol: fără Anchor, Genre, Segment, Brand | credite reale |
| skills | 15 / **20** / 15 / 15 | cota din Skills cerute de Project | orice Anchor în afară de Project cu Skills (doar 8 Projects au Skills) | editorial |
| roles | 15 / 15 / 15 / 10 | 1 dacă poate juca un Open Role, altfel 0 | orice Anchor în afară de cele 8 Projects cu Open Roles | editorial (`talent_roles`) |
| genre | 10 / **20** / 10 / 5 | Talent vs Talent: J=0 → 0,3; 0<J<1 → **1,0**; J=1 → **0,6**. Vs Project: cota | fără Anchor, Segment, Brand | editorial |
| experience | 5 / 5 / 10 / 10 | are alt Project de tipul cerut | fără `projectType` | credite reale |
| platform | 5 / 5 / 5 / 10 | ≥1 platformă comună → 1, altfel 0,3 | una din părți fără Platform | editorial |
| home | 5 / 5 / 5 / 5 | 1 dacă nu e External | niciodată | Divizie |

Profil (`profiles.ts`): `song`/`music_video` → muzică; `brand_campaign` → marketing; alt tip → entertainment;
fără `projectType` → baseline (tabelul de mai sus, coloana 1).

Grupuri (`pairs.ts`): fiecare componentă pe fiecare pereche, apoi media. `skills` și `roles` sunt
**mereu** 0,5 la grupuri fără Project Anchor (`scoreGroup.ts:38-39`). Grup cu Project Anchor, preferință
Auto: `connection` = 6 p. pentru o pereche cu credit comun + 6 p. per Project comun cu ≤3 Talente
(1 p. dacă e distribuție mare), plafon 20; colaborator comun = 4 p.; nimic = 0 (`pairs.ts:35-55`).

Ordine (`order.ts`): scor desc., apoi **suma Reach desc.**, apoi id. La egalitate decide mereu audiența mai mare.

„De ce primul” (`compare.ts:whyFirst`, `OpportunityCard.tsx:180-204`): compară nr. 1 cu nr. 2 doar pe
componentele aplicabile; „Mai bine” = cel mult 2 componente cu cea mai mare diferență (puncte/max),
„Mai slab” = una unde nr. 2 stă mai bine. Dacă toate diferențele sunt 0: „Egal cu {nr. 2} la fiecare
parte: ordinea lor nu contează.” Ordinea reală vine atunci din Reach, care nu e spus pe card.
Celelalte carduri arată „Avantaj” (`edgeOf`: componenta cea mai peste mediana listei) sau „Punct forte”.

Plafoane practice: la Talent Anchor + people (cazul cel mai des) `skills` 8, `roles` 8, `experience` 3
sunt constante (19 p. din 100 identice la toți), iar `home` e 5 la toți cei din casă.

## 2. Egalități și putere de discriminare (măsurat pe toate Anchor-ele)

Comenzi: `npx tsx pregatire/explorare/tools/b-ties.ts` (ieșire `tools/b-out-ties.txt`),
`b-share.ts` (`tools/b-out-share.txt`), `b-conn.ts`. Neon v8, `today` 2026-12-18, Query implicit
(`fillQueryDefaults`) pentru fiecare Anchor; la people am cerut lista completă (limit 1000) ca să văd toți candidații.

| Familie de căutări | Căutări | Egalitate pe locul 1 | Egalitate în top 3 | Scoruri distincte în top 10 (medie) | Nr. 1: min / median / max |
|---|---|---|---|---|---|
| Talent Anchor, people | 118 | **53** | 91 | 4,7 | 68 / 84 / 84 |
| Talent Anchor, grup de 2 | 118 | 51 | 88 | 4,9 | 66 / 82 / 84 |
| Project (Open Roles sau `video_series`), people | 32 | 19 | 23 | 3,9 | 60 / 76 / 85 |
| Genre Anchor, people | 12 | 11 | 12 | **1,5** | 60 / 60 / 60 |
| Segment Anchor, people | 12 | 9 | 12 | 2,8 | 45 / 55 / 62 |
| Brand Anchor, people | 10 | 5 | 6 | 4,2 | 50 / 64 / 66 |
| Fără Anchor (grupuri 2/3, people cu `projectType`) | 10 | **10** | 10 | 1,3 | 55 / 59 / 84 |

### B1. Egalitatea pe primul loc e regula, nu excepția
- Simptom: „Egal cu X la fiecare parte: ordinea lor nu contează” (predare §6, comedie, campanie de vară).
- Cauză: 3–4 componente sunt constante la toți candidații în majoritatea căutărilor (vezi B2), iar cele care
  variază au puține valori posibile (segmente: 12 în total, 3 pe Talent; `genre` are 3 trepte; `connection` 3 trepte).
  Scorul are un **plafon** atins des: la Talent Anchor, 25+20+8+8+10+3+5+5 = 84; în 69 din 118 căutări nr. 1
  are 84, cu 133 de candidați la plafon în total. Ordinea reală între ei e Reach-ul (`order.ts`), nespus pe card.
- Dovadă: `tools/b-out-ties.txt`. **53/118** pe Neon v8. Extreme: George Tănase 13 la egalitate pe locul 1 (79),
  MIRA 7 (84), Delia 5 (84). Fără Anchor, people: `projectType: video_series` 32 la egalitate (59),
  fără nimic 55 la egalitate (55); grupuri de 2 fără Anchor: 27 la 84.
- Cât de des: 45% din căutările pornite de la o persoană, 59% la Projects, 92% la Genre, 100% fără Anchor.
- Direcția de reparare: nu se repară cu ponderi; vezi §6 (argumente din credite).
- Ce cod se poate șterge sau simplifica: textul „Egal cu…” și `whyFirst.equal` dispar dacă nu mai e scor.
- Legătură: **confirmă C3**.

### B2. Componente care nu discriminează deloc
- Simptom: puncte afișate pe card care sunt identice la toți (ex. „Skill-uri”, „Roluri”: „Nu face parte din această întrebare”).
- Cauză: „nu se aplică” = 0,5 × max dat tuturor (`scorePerson.ts:toReason`, `scoreGroup.ts:38-39`).
- Dovadă (câte căutări au componenta constantă la toți candidații): Talent Anchor people: `skills=8`, `roles=8`,
  `experience=3` în **118/118** (19 p. din 100 identice). Genre Anchor: 7 din 8 componente constante în 12/12
  (doar `home` variază: **100% din varianța scorului vine din „Din casă”**, `b-out-share.txt`). Segment Anchor:
  6 constante; restul = `audience` (54%) și `home` (46%). Project Anchor: `audience=10` constant în 14 din 32
  (Projects fără segmente), `skills`/`roles` constante în 24/32 (doar 8 Projects au Skills/Open Roles).
- Cota din varianța scorului (Var S = Σ Cov(cᵢ,S), toți candidații), Talent Anchor people: audience 48%,
  connection 33%, genre 13%, home 6%, restul 0%. Project people: connection 31%, experience 28%, genre 17%, audience 10%.
- Cât de des: în toate căutările.
- Direcția de reparare: o componentă care nu se aplică nu se afișează și nu adună puncte.
- Ce cod se poate șterge sau simplifica: ramurile „not applicable = HALF” și Reason-urile cu `applicable:false` din UI.
- Legătură: confirmă C3 și C4.

### B3. La Anchor Genre sau Segment ordinea e arbitrară
- Simptom: „cine face comedie?” sau „cine se adresează adolescenților?” dă 11–28 de Talente la același scor.
- Cauză: Genre Anchor: toți candidații au Genre-ul (filtru, `candidates.ts` regula 5), deci `genre` = 1 la toți;
  restul e „nu se aplică”. Segment Anchor: J = 1/(nr. de segmente ale Talentului), deci **un Talent cu un singur
  segment iese primul**: cine are mai puține etichete „se potrivește mai bine”.
- Dovadă: `b-out-ties.txt` (Pop: 28 la 60; Vlog/Lifestyle 15 la 60; „Adolescenți urbani…” nr. 1 la 62 = cei cu 1 segment).
- Cât de des: 23 din 24 de căutări Genre/Segment au egalitate în top 3.
- Direcția de reparare: Genre/Segment sunt filtre, nu Anchor de clasament; lista se ordonează după dovezi (§6).
- Ce cod se poate șterge: coloanele `genre`/`segment` din `target.ts` dacă devin filtre.
- Legătură: confirmă C3.

### B4. Cine a lucrat direct cu Anchor-ul e împins în afara top 10 (Discovery implicit)
- Simptom: „o colaborare documentată poate coborî scorul” (Delia și The Motans).
- Cauză: preferința `auto` = Discovery (`values.ts:connectionValue`): direct = 0,6 × 20 = **12 p.**,
  colaborator comun = **20 p.** O colaborare reală costă 8 puncte față de un necunoscut cu un prieten comun.
  E exact ce scrie `engine.md` (tabelul „Connection preference”), deci e o decizie de design, nu un bug de cod.
- Dovadă: `b-conn.ts` pe 118 Talent Anchor: nr. 1 a lucrat direct cu Anchor-ul în **2** căutări, prin
  colaborator comun în **113**. Din 808 colaboratori direcți, **714 (88%) sunt în afara top 10**. În top 10:
  94 direcți, 947 prin colaborator comun, 139 fără legătură.
- Cât de des: la orice căutare cu Team (Talent sau Project Anchor) fără preferință explicită.
- Direcția de reparare: pentru un om de la Global, „au lucrat deja împreună” e un argument pozitiv sau o
  informație, nu o penalizare. Lista „cine nu a mai lucrat cu X” e un filtru (`never_worked`), nu un bonus ascuns.
- Ce cod se poate șterge: tabelul de preferințe (`connectionPreference` auto/discovery/balanced/proven) devine
  inutil dacă legătura se arată ca fapt, nu ca puncte.
- Legătură: confirmă C3; **nou**: e chiar regula din docs, nu o eroare.

### B5. „Din casă” decide primul loc des
- Simptom: „De ce primul: Din casă” (Cătălin Bordea vs Radu Bucălae).
- Cauză: `home` e singura componentă mereu aplicabilă și diferă 5 p. între intern și External; cu restul egal, decide.
- Dovadă: `b-out-share.txt`: la Talent Anchor people, când nr. 1 ≠ nr. 2 pe componente, prima componentă
  „Mai bine” e `home` în **25 din 72** de cazuri (`audience` 27, `genre` 11, `platform` 6, `connection` 3);
  la grupuri de 2: `home` 28 din 67.
- Cât de des: ~1 din 5 căutări pornite de la o persoană.
- Direcția de reparare: „e de la Global” e un filtru sau o etichetă pe card, nu un motiv de clasare.
- Legătură: confirmă C3.

## 3. Cazurile concrete din predare §6

Comandă: `npx tsx pregatire/explorare/tools/b-cases.ts` (ieșire `tools/b-out-cases.txt`). Query-urile sunt cele
scrise de model în `tools/out-sectiunea6.txt` (Faza 0), rulate direct pe Engine.

### B6. `reach_gap` („Diferență mare de reach”) nu informează
- Simptom: același avertisment pe toate cardurile la INNA; la Minte-mă frumos „între Cătălin Bordea și Selly”.
- Cauză: `risks.ts:reachGap`: Risk când reach-ul mic / reach-ul mare < 0,1, pe fiecare pereche comparată
  (cu `people`: Candidatul cu fiecare Talent din Team). Reach-ul variază de la 541 la 8,41 mil. (median 231.000),
  deci pragul de 10× e atins des. La Project Anchor, Team-ul e cine e creditat pe serie: la Minte-mă frumos
  Team = doar **Selly** (gazda, 3,95 mil.), de aici „Bordea și Selly”; utilizatorul nu știe că Selly e „Team”.
- Dovadă: 30% din toate perechile de Talente cu reach cunoscut (1.690/5.560) au `reach_gap`. Talent Anchor,
  top 10: 274/1.180 carduri (23%); **10/10 carduri** la INNA (8,41 mil.), Bastien (2.750) și Tania Popa (541);
  la INNA orice Talent sub 841.000 urmăritori (adică ~80% din catalog) primește avertismentul.
- Cât de des: la fiecare căutare pornită de la un Talent foarte mare sau foarte mic, și la Projects găzduite de Selly.
- Direcția de reparare: scos ca Risk. Reach-ul ambilor se poate arăta ca fapt („2.000 vs 8,4 mil. urmăritori”)
  doar unde contează (campanii). Nu e un risc de casting în sine.
- Ce cod se poate șterge: `reachGap` și codul `reach_gap` din `risks.ts`, mesajele lui, testele.
- Legătură: confirmă C3 și C4.

### B7. „Legătură 20/20” pentru trei oameni care n-au lucrat niciodată împreună
- Simptom: grupul George Tănase + Mihai Bobonete + Nelu Cortea, „Legătură 20/20”, 0 perechi directe.
- Cauză: două lucruri distincte.
  1. **Codul respectă regula de graf.** `indexData.ts` (strong links) ia orice Project `direct` (realizat, nu
     lineup, nu compilație) și exclude doar creditele `series_guest` și compilațiile (`history.ts:appearanceOnly`).
     `data-model.md`, Graph rule 4: „For co-appearance require both Talents on the same individual episode” —
     deci gazda și invitatul pe același episod de podcast **sunt** legătură directă, spre deosebire de festival.
     Nu e un bug; e o decizie de docs, și una apărabilă (o oră de discuție față în față).
  2. **Punctajul maxim vine din Discovery**: niciuna din cele 3 perechi n-a lucrat direct, toate au un colaborator
     comun (Bordea, Micutzu, Puya) → valoare 1,0 → 20/20 (`values.ts:connectionValue`). Eticheta „Legătură”
     promite mai mult decât „au un cunoscut comun”. Bordea are 18 colaboratori direcți: e un hub care face pe
     aproape oricine din comedie „la distanță 2”.
- Dovadă: query „Grupuri de 3, Comedie” → trio-ul are 81 (azi, pe Neon v8; Alex a văzut 83), conn 20/20,
  căi: Tănase → Bobonete via Bordea (iUmor S14E7, cast 3; DA BRAVO! #97, cast 2), Bobonete → Cortea via Puya
  (DA BRAVO! #84; America Express – Drumul Aurului, serie cu 5 concurenți). Primele 4 grupuri sunt toate la 81,
  toate cu 20/20 prin Bordea. Skills/Roles „nu fac parte din întrebare” = 8+8 p. gratuite; „Din casă 2/5” = 2 din 3 sunt External.
- Cât de des: la orice grup fără Anchor (B4: 947 din 1.180 de carduri din top 10 la Talent Anchor sunt „prin colaborator comun”).
- Direcția de reparare: legătura se spune ca fapt („Nu au lucrat împreună. Toți trei au fost la Cătălin Bordea:
  iUmor S14E7, DA BRAVO! #97, A fost o Glumă Ep. 60”), nu ca 20/20. Regula de graf poate rămâne; de decis
  cu omul dacă un episod de podcast cu 2 persoane se numește „au lucrat împreună” sau „au stat de vorbă la X”.
- Legătură: confirmă C3; infirmă parțial ipoteza că `connection.ts` ar încălca regulile de graf.

### B8. „Din casă” ca motiv principal (Minte-mă frumos)
- Simptom: Bordea primul cu „Din casă · Din grup” față de Radu Bucălae, „Gen · Radu Bucălae stă mai bine aici”.
- Cauză: query-ul modelului (`roles: [guest]`) dă azi Adrian Pov 71, apoi **7 Talente la 66**. Bordea și Bucălae au
  aceleași puncte peste tot, cu două excepții care se anulează: Bordea `genre` 0/10 + `home` 5/5, Bucălae
  `genre` 5/10 + `home` 0/5. `whyFirst` → „Mai bine: home, Mai slab: genre”. Ordinea între cei 7 de 66 e Reach.
  Pe deasupra, Ionuț Rusu (a fost la Testul Poligraf cu Selly, colaborare directă) are 63 < 66: **cunoașterea
  directă a gazdei îl coboară** (B4). Anchor-ul „Minte-mă frumos · Ediții cu Adrian Elicopter” e un grupaj de
  catalog cu 3 ediții; Adrian Elicopter e exclus ca invitat trecut (`returningGuests: false`).
- Dovadă: `b-cases.ts` → `tools/b-out-cases.txt` („Minte-mă frumos, roles guest”); `compare.ts:whyFirst`.
- Cât de des: B5 (`home` e primul „Mai bine” în ~35% din cazurile ne-egale la Talent Anchor).
- Direcția de reparare: pentru invitați la o emisiune argumentele utile sunt: a mai fost la emisiuni similare
  (care), îl cunoaște pe host (unde), e din casă (etichetă, nu motiv). Vezi §6.
- Legătură: confirmă C3.

### B9. INNA, piesă, „cu cine nu a mai lucrat”: filtrul e corect, ordinea nu are sens pentru A&R
- Simptom: DOMINO (producător, 2.000 urmăritori) primul cu 83.
- `never_worked` **e respectat corect** față de regula din docs: niciunul din cei 10 nu are credit direct cu INNA
  (colaboratorii ei direcți: SICKOTOY, Antonia, Eva Timush, Marcel Botezan, Sebastian Barac, Carla's Dreams,
  Bogdan Păun, David Ciente, The Motans; niciunul în listă). **Dar** Alex Velea (nr. 2), Alina Eremia și Erika Isac
  au fost pe același afiș cu INNA (Beach, Please! 2025/2026, NIBIRU Galaxia 2026). Regula de graf le tratează ca
  co-participare, deci corect excluse din „au lucrat”; cardul nu spune însă nimic despre asta.
- De ce DOMINO 83 (profil muzică): audience 15/15 (2 din 4 segmente comune = J 0,5, ideal pentru `balanced`),
  connection 15/15 (prin Eva Timush, Discovery), genre 20/20 (pop, dance + pop-oriental: J între 0 și 1 = maxim),
  experience 5, platform 5, home 5; skills/roles 10+8 gratuite. Tipul lui (producător) și Reach-ul nu intră în scor
  (`engine.md`: „Persona, Trend and Reach never change the score”). Alina Eremia ia doar 12/20 la gen pentru că are
  **exact** genurile INNA (J = 1 → 0,6): a avea același gen e penalizat.
- Cu `worked_before`: David Ciente 74, Antonia 70, The Motans 68 (connection 9/15 pentru colaborare directă).
- Cât de des: orice căutare de featuring/piesă pornită de la un artist.
- Direcția de reparare: „nu a mai lucrat” rămâne filtru; cardul spune tipul („producător”) și faptele (afiș comun,
  piese în același gen, colaboratori comuni). Talent type ar trebui să fie un filtru întrebat sau dedus („artist” vs „producător”).
- Legătură: confirmă C3; parțial C1 (nu se știe dacă omul voia artist sau producător).

### B10. Testul Poligraf „de mai multe ori”: ordine alfabetică și contorul de pe rând
- Ordinea: `runEngine` cu `intent: facts` întoarce `candidates.ids.map(evidenceFor)` (`engine.ts:52-55`), deci
  ordinea id-urilor (≈ alfabetică). E exact ce cere `engine.md` („returning Talent ids … in stable id order”);
  nu există nicio sortare după numărul de apariții. Azi: 10 Talente (Albert NBN și Gheboasă au 3, restul 2).
- Contorul: valorile sunt corecte (Adrian Elicopter: 2 episoade individuale, 2026-12-26 cu Petre Ștefan și
  2024-02-25 cu Iorga; nicio compilație sau credit de serie numărat). Rândul compact din `FactList.tsx:25-28`
  afișează „Participări documentate · {n}” și **doar `credits[0]`** (cea mai nouă); restul apar numai în panoul
  deschis. Nu e eroare de date, e o alegere de afișare care pare contradicție.
- Direcția de reparare: la o întrebare cu „de mai multe ori / cel mai des”, sortare după numărul de credite
  (desc.), apoi data ultimei apariții; pe rând „2 apariții: 26 dec. 2025, 25 feb. 2024”.
- Ce cod se poate simplifica: nimic de șters; o sortare în plus (docs întâi).
- Legătură: confirmă C4; nou: ordinea vine din docs.

### B11. Delia + The Motans: colaborarea documentată coboară scorul (confirmat), iar 66 nu înseamnă nimic
- Simptom: „Compatibilitatea grupului 66” pentru o pereche aleasă de utilizator.
- Dovadă: idee fixă Delia + The Motans (`music_video`) = **66**: audience 6/15, connection **9/15** (au 2 credite
  directe: „Rămâi”, „Weekend”), skills 10/20 și roles 8/15 gratuite (nu se aplică), genre 20, experience 5, platform 5,
  home 3 (Delia e External). **Aceeași pereche fără creditele comune (simulat în memorie): 72.** Cu preferința
  `proven`: 72. În căutarea pornită de la Delia, The Motans e pe locul **32 din 117** (61), deși sunt colaboratori dovediți.
- Ce înseamnă 66: 18 p. sunt „nu se aplică”, 3 p. pierdute pentru că Delia nu e din casă, 6 p. pierdute pentru că au
  lucrat deja împreună, 9 p. pierdute pentru că publicul lor se suprapune mult (`balanced` vrea J = 0,5). Nimic din
  asta nu ajută la decizia „facem un videoclip?”.
- Ce ar trebui arătat în loc: „Au lucrat împreună de 2 ori: Rămâi (videoclip), Weekend (videoclip)” + genuri comune
  + public comun / public nou + ultimul credit al fiecăruia. Fără cifră.
- Ce cod se poate șterge: scorul pentru idei fixe (`engine.ts` ramura `ideas` cu `fixed` → `groupOpportunities`);
  rămâne doar alegerea formatului (`groupIdea`) și dovezile.
- Legătură: confirmă C3.

## 4. Ce depinde de valori inventate și de etichete editoriale

### B12. Scorul vine în principal din etichete editoriale, nu din credite
- Simptom: clasamentul nu se poate apăra în ședință („de ce el?” → „2 din 4 segmente de public comune”).
- Cauză: componentele `audience`, `genre`, `skills`, `roles`, `platform` citesc legături puse de mână
  (`talent_audiences`, `talent_genres` etc.; `dataset-template.md`: segmentul e „an editorial classification”).
  Creditele reale intră doar prin `connection` și `experience`.
- Dovadă (`b-share.ts`, `tools/b-out-share.txt`), cota din **diferențele** de scor dintre candidați:
  | Familie | editorial | credite | Divizie (`home`) |
  |---|---|---|---|
  | Talent Anchor, people | **61%** | 33% | 6% |
  | Talent Anchor, grup de 2 (top 10) | 69% | 27% | 3% |
  | Project Anchor, people | 39% | **59%** | 2% |
  | Segment Anchor | 54% | 0% | 46% |
  | Genre Anchor | 0% | 0% | 100% |
  Puncte medii la Talent Anchor (toți candidații): editorial 35,2, credite 12,4, Divizie 2,3, iar
  ~19 din ele sunt „nu se aplică” acordate tuturor. Iar cei 33% din credite răsplătesc „cunoscut comun” peste „au lucrat împreună” (B4).
- Cât de des: în orice clasament.
- Direcția de reparare: §6.
- Legătură: confirmă C3.

### B13. Golirea valorilor demo, simulată în memorie: nimic nu se strică în Engine, dar clasamentul nu se schimbă deloc
- Ce am golit (`b-demo.ts:stripDemo`): toate Fee (36), toate Budget (18 Projects: 10 campanii, 5 propuse,
  Testul Poligraf, BigBro, A fost o Glumă), unavailability (5), exclusivities (4), restrictions (0), cele 10 Brands
  cu `brand_audiences` și cele 10 campanii (+10 credite), cele 5 Projects propuse pentru 2027 cu Open Roles/Skills.
  Open Roles de la cele 3 emisiuni rămân (decizia din predare §5).
- Rezultat (`tools/b-out-demo.txt`):
  - Zod (`activeDataSchema`): ok. `checkRecordRules`: 0 probleme. **`checkGraphRules`: 10 probleme**: cele 5
    `brandCategories` rămân fără Brand (Graph rule 1, „used at least once”) și neatinse (rule 2). Consecință:
    `loadDataset` (`seedFiles.ts:50`) și `db:import` (`import.ts:33`) **refuză** un Dataset golit așa. Trebuie golite
    și `brandCategories`, sau regula schimbată în docs.
  - Promptul Interpret se construiește (52.515 vs 53.583 caractere): e alt prompt, deci regula 17 (încălzire) se aplică.
  - Engine: 0 crash-uri. 15 erori `rule 7: not in Active Data` = exact căutările cu Anchor un Brand (10) sau un
    Project propus (5): orice link, exemplu sau buton care le folosește trebuie scos odată cu datele.
  - Clasamente: pe 118 Talent Anchor (people și grupuri), 32 Projects, 24 Genre/Segment, 10 fără Anchor:
    **nr. 1 schimbat în 0 căutări, suprapunere top 10 = 100%** (94% fără Anchor), egalitățile identice (53 → 53).
    Valorile demo nu intră în scor (doar `experience` la `brand_campaign`).
  - Ce dispare: `over_budget` (2 carduri), `brand_category_conflict` (4), `hidden.unavailable/exclusivity`,
    `fee_missing` (290 → 270; dar apare la **toate** cardurile când Query-ul are buget), linia de onorariu de pe card
    devine „Onorariu necunoscut” peste tot (`OpportunityCard.tsx:68-76`).
  - „Campanie” fără Anchor (`projectType: brand_campaign`): înainte INNA, Selly, Antonia, Ionuț Rusu, Alina Eremia la
    **59** = exact Talentele cu campanii **fictive** (`experience` 10/10); după: toți la **49**, ordinea = Reach.
    Deci răspunsul de azi la „campanie de vară” e construit integral pe campanii inventate.
- Cât de des: toate căutările cu buget, Brand, perioadă sau tip campanie.
- Direcția de reparare: golirea e sigură pentru Engine; trebuie decis ce se întâmplă cu `brandCategories`, cu Brand ca
  Anchor (ascuns, cum propune predarea) și cu întrebările de campanie (un răspuns onest: „nu am campanii documentate”, §6 Q4).
- Ce cod se poate șterge (dacă golirea e permanentă): `over_budget`, `brand_category_conflict`, `fee_missing`,
  regula 7 din `candidates.ts` (exclusivitate), `targetBrandConflict`, profilul `marketing`. Docs întâi.
- Legătură: confirmă C3; nou (blocajul din Graph rules).

## 5. Ecranul Edit, simulat în memorie

Comandă: `npx tsx pregatire/explorare/tools/b-edit.ts` (ieșire `tools/b-out-edit.txt`). Aceeași cale ca aprobarea:
`readChange` (validare + reguli Dataset) + `resultOf` (`src/server/proposals/`), fără Store. Rulat pe Neon v8 și pe datele golite.

### B14. Indisponibilitatea și restricția funcționează, dar indisponibilitatea cere o perioadă în întrebare
- Indisponibilitate pentru nr. 1 (iRaffael) la Testul Poligraf, 10–20 martie 2027, căutare cu martie 2027:
  `hidden.unavailable` 0 → 1 (pe datele golite), iRaffael dispare, Adrian Pov devine nr. 1. **Corect.**
- Aceeași căutare **fără perioadă**: nicio schimbare, doar Unknown `availability_not_checked`
  (`candidates.ts:79-80`: indisponibilitatea se verifică doar dacă Query-ul are `periodStart`/`periodEnd`).
  Perioadă care nu se suprapune (aprilie): nicio schimbare. Corect după docs, dar în demo întrebarea trebuie să
  conțină o dată („în martie”), altfel aprobarea din Edit pare să nu aibă efect.
- Restricție nr. 1 – gazda (Selly): `hidden.restriction` 0 → 1, dispare. **Corect.**
- Restricție între Alex Velea și partenerul din grupul nr. 1 (rareș): grupul dispare, dar `hidden.restriction` rămâne
  **0** (regula de grup din pasul 3 nu e numărată în `hidden`, conform docs). Utilizatorul nu află de ce a dispărut.
- Anchor indisponibil (Alex Velea 1–5 martie, căutare pe tot martie): listă goală + `anchor_unavailable`. Corect după
  docs; o suprapunere de 5 zile golește toată luna, fără propunere de alternativă.
- Lista factuală (`intent: facts`) cu perioadă: Albert NBN indisponibil → 10 → 9 Talente. `engine.md` („History and
  intent”): „Talent facts evaluate … over all Talents **without casting exclusions**”. `engine.ts:52-55` trece prin
  `selectCandidates` (cu regula 6). Diferență mică cod/docs; de verificat dacă Interpret pune vreodată perioadă pe facts.
- Legătură: nou.

## 6. Alternativa: candidați eligibili, fiecare cu argumente din credite

Prototip: `npx tsx pregatire/explorare/tools/b-argumente.ts` (ieșire `tools/b-out-argumente.txt`). Eligibilitatea e
exact cea a Engine-ului de azi (am luat Candidații din `runEngine`, deci filtre, invitați trecuți, `never_worked`,
indisponibilitate etc. rămân). În loc de scor: 2–4 rânduri de fapte din `DataIndex` și o ordine lexicografică
scrisă deasupra listei. Nicio etichetă editorială nu decide ordinea (segmentele apar doar ca informație).

### Ce date există pentru fiecare candidat (toate derivate, nimic stocat)
- credite directe pe tipul cerut (`projectsOf` + `history.direct`, cu tipul părintelui pentru episoade), cu rol și dată;
- relația cu Anchor-ul/Team-ul: credite comune (`sharedProjects`), afiș comun (lineup, separat), colaborator comun
  cu cercul cel mai mic (`closestMiddle`) și proiectul de pe fiecare parte;
- colaboratori comuni de un anumit tip (ex. producători comuni cu INNA);
- apariții ca invitat pe emisiuni (episoade cu rol `guest`), grupate pe emisiune;
- genurile proiectelor (moștenite de la serie pentru episoade); Divizie, Reach, platforme (fapte publice).
- Limită: mediana e 5 credite pe Talent, 26 din 118 au ≤ 2. Pentru ei cardul spune onest „fără credite de acest tip”.

### Comparație pe 5 Query-uri tipice

| Query | Azi (scor) | Prototip: nr. 1 și argumentele lui | Egalitate pe locul 1 |
|---|---|---|---|
| Q1. Următorul invitat la Testul Poligraf | iRaffael 77 (audience, skills, roles, genre…) | xSlayder: „Invitat în 4 episoade la 2 emisiuni (Jocuri cu xSlayder ×3, Theo Zeciu ×1), ultima nov. 2026; nu a lucrat cu Selly, legătură prin Theo Zeciu (Buzz House: The Movie 2)”. Nr. 2 Cătălin Bordea: „M.C.N. Podcast, DA BRAVO ×2”. | azi 1; prototip 1 |
| Q2. Piesă pentru INNA, cu cine nu a mai lucrat | DOMINO 83 (producător, 2K), motiv „2 din 4 segmente” | Alina Eremia: „7 piese pop/dance ca artist, ultima mar. 2026; producători comuni cu INNA: Marcel Botezan, Sebastian Barac, SICKOTOY; pe același afiș la Beach, Please! 2025 și NIBIRU Galaxia 2026 (nu e colaborare)” | azi 1; prototip 1 |
| Q3. Echipă de 3, serie nouă de comedie | Tănase + Bobonete + Cortea 81, „Legătură 20/20”, 0 perechi directe; 4 grupuri la 81 | Bordea + Tănase + Micutzu: „toate 3 perechile au lucrat împreună (Bordea–Micutzu ×12, ultima A fost o Glumă Ep. 68, dec. 2026); toți au serie; 17/12/23 credite de comedie” | azi ≥ 4 la 81; prototip 1 |
| Q4. Campanie de vară | INNA = Selly = … 59, din campanii **fictive** | Nu există campanii reale (0 din 10). Răspuns onest: „Nu am campanii documentate; spune-mi brandul, publicul sau bugetul”, eventual lista după reach și platforme, spusă ca atare. | azi 9 la 59 |
| Q5. Idee Delia + The Motans | „Compatibilitate 66” (penalizat pentru colaborare) | „Au lucrat împreună ×2: Rămâi (apr. 2019, lead/featured), Weekend (mar. 2017); colaboratori comuni SICKOTOY, Bogdan Păun; ultimele piese: iun. 2026 amândoi” | n/a |

Criteriile de ordine, transparente și scrise pe ecran („Ordonat după: …”), câte unul pe tip de întrebare:
- invitat la emisiune: emisiuni diferite la care a fost invitat ↓, legătura cu gazda (direct > prin cineva > nimic) ↓, ultima apariție ↓;
- featuring: tipul cerut (artist/producător), piese în genurile Anchor-ului ↓, colaborări muzicale ↓, producători comuni ↓, ultima piesă ↓;
- echipă: perechi care au lucrat deja împreună ↓ (sau ↑ dacă omul cere „oameni noi”), experiență în format ↓, ultima colaborare ↓;
- pereche fixă: fără ordine, doar fapte;
- campanie: fără campanii reale nu se ordonează după „potrivire”; se spune ce lipsește.
Fiecare criteriu e un număr sau o dată din credite, deci egalitățile devin rare (1 pe locul 1 în Q1–Q3) și,
când apar, sunt reale și explicabile („au același număr de apariții; ordonat după ultima”).

### Ce cod din `src/engine/` s-ar păstra, simplifica, șterge
- **Păstrat** (eligibilitate și fapte, cea mai solidă parte): `candidates.ts`, `conditions.ts`, `history.ts`, `indexData.ts`,
  `connection.ts` (căile și `closestMiddle` devin argumente), `pairHistory.ts`, `capacity.ts`, `positions.ts`,
  `groupConditions.ts`, `groupEnumeration.ts`, `projectFacts.ts`, `ideas.ts` (alegerea formatului), `experience.ts` (devine numărare).
- **Simplificat**: `target.ts` (rămân Team, tip, Open Roles; Genre/Segment devin filtre), `people.ts`, `groups.ts`,
  `projectGroups.ts`, `projects.ts` (produc argumente + cheie de ordine în loc de Reasons), `order.ts` (comparator pe cheie),
  `risks.ts` (rămâne `recent_collaboration` ca fapt; `reach_gap` dispare; `over_budget`/brand doar cu date reale),
  `unknowns.ts` (rămâne `availability_not_checked`).
- **Șters**: `values.ts`, `profiles.ts`, `fraction.ts`, `scorePerson.ts`, `scoreGroup.ts`, `scoreProjectGroup.ts`, partea de scor din
  `pairs.ts`; în UI `compare.ts` (`whyFirst`, `edgeOf`), `ScoreMark.tsx`, propozițiile de Reasons din `src/i18n/sentences.ts`.
  Ordin de mărime: ~1.300 de linii de cod de scor/clasare și ~1.550 de linii de teste (`scorePerson`, `scoreGroup`,
  `fraction`, `values`, `workedExamples`, `quality`, `rankGroups`, `risks`, `unknowns`), din care o parte se rescriu.
  Câmpurile Query `profile`, `goal`, `connectionPreference` devin inutile (le scrie modelul azi: atinge promptul Interpret, deci regula 17).

### Recomandare: înlocuiește scorul cu argumente
- **Varianta A, repari scorul.** Ce ar trebui schimbat: „nu se aplică” = 0 și ascuns; `connection` auto = proven sau
  scos; `genre` J=1 nu mai e penalizat; `reach_gap` scos; tie-break explicat. Cost: rescrierea pasului 4 din `engine.md`,
  a celor 3 worked examples și a ~1.500 de linii de teste; ~2–3 zile. Rămâne: un număr construit din 12 segmente și
  ~3 etichete pe Talent, pe care nimeni de la Global nu-l poate apăra; egalitățile scad, dar nu dispar (datele sunt grosiere:
  egalitățile de azi vin din plafon și din trepte, nu din ponderi); „66” la perechea fixă tot nu înseamnă nimic.
- **Varianta B, argumente din credite (recomandată).** Cost: docs întâi (`engine.md` pașii 4–6, `card-detail.md` blocul 5,
  `ask.md` cardul, `i18n.md`, glosarul la „Opportunity Score”), apoi un modul de argumente (~300–400 de linii pe structurile
  existente; prototipul are ~150), cardul UI (cine + 2–3 fapte + „Ordonat după”), Pitch-ul primește faptele (`pitchReasons.ts`
  le transformă deja în nume, fără puncte). ~4–6 zile cu UI și teste. Câștig: fiecare rând de pe card e verificabil cu o sursă
  (exact viziunea din predare §4), dispar egalitățile false, „Din casă” ca motiv, `reach_gap`, penalizarea colaborărilor.
  Risc: Talentele cu puține credite au carduri sărace (26/118); e onest și arată unde trebuie completat catalogul.
- De ce B: B4, B11 și B13 arată că problema nu e de ponderi. Scorul răsplătește necunoscuții cu un prieten comun, ignoră
  valorile demo (deci golirea lor nu-l repară) și 61% din diferențele lui vin din etichete. Faptele pe care se sprijină
  B există deja în Engine.

## Ce merge și trebuie păstrat
- Engine-ul e determinist, rapid și robust: ~330 de căutări (inclusiv grupuri de 3 pe 118 Talente) în ~7 s
  (`b-ties.ts`); 0 crash-uri după golirea valorilor demo (B13).
- Filtrele dure sunt corecte: `never_worked` (B9), restricțiile și indisponibilitatea (B14), excluderea invitaților
  trecuți (Adrian Elicopter scos de la Minte-mă frumos, B8), festivalurile nu sunt colaborare (B9).
- Faptele sunt corecte: contorul de la Testul Poligraf numără doar episoade individuale (B10).
- Căile de legătură aleg intermediarul cu cercul cel mai mic (`connection.ts:closestMiddle`): exact materialul pentru
  argumente („prin Theo Zeciu: …”).
- Calea de aprobare e pură (`readChange` + `resultOf`), deci „ce se schimbă după Edit” se poate simula și testa fără Store.

## Întrebări pentru om
1. Scor reparat (A) sau argumente din credite (B)? Recomand **B** (§6).
2. Un episod de podcast cu gazdă + invitat e „au lucrat împreună”? Docs spun da (Graph rule 4). Recomand: da, dar cardul
   spune tipul („au fost împreună în DA BRAVO! #97”), ca omul să judece.
3. „Au lucrat deja împreună” e plus sau minus? Azi e minus implicit (Discovery, B4). Recomand: neutru, afișat ca fapt;
   ordinea se schimbă doar când omul cere („oameni noi” / „care s-au dovedit”).
4. „O piesă cu INNA”: artiști, producători sau ambii? Recomand: artiști implicit, producătorii ca grup separat sau la cerere.
5. După golirea Brand-urilor: ștergem și `brandCategories` sau relaxăm Graph rule 1 în docs? (fără una din ele seed/import refuză, B13).
6. La „de mai multe ori / cel mai des”, lista factuală se sortează după numărul de apariții? Recomand da (schimbare în `engine.md`).
7. Lista factuală cu perioadă ascunde Talentele indisponibile, contrar `engine.md`: păstrăm sau aliniem codul la docs (B14)?

## Ce n-am apucat
- Nu am apelat modelul: toate reproducerile folosesc Query-urile scrise de model în Faza 0 (`out-sectiunea6.txt`),
  rulate direct pe Engine. Diferențele față de ce a văzut Alex (trio 81 vs 83, Bordea nu mai e primul la Minte-mă frumos,
  10 vs 11 la Poligraf) vin din date mai noi; nu le-am urmărit mai departe.
- Nu am măsurat egalitățile pentru `groups` cu Project Anchor (`projectGroups.ts`), grupuri de 3 cu Talent Anchor și `resultType: projects`.
- Nu am rulat testele pe un seed golit: ~30 de fișiere de test citesc `data/seed` (ex. `src/engine/demo.test.ts` are 19
  referințe la valori demo); lista testelor care ar pica trebuie făcută înainte de golire.
- Nu am verificat în UI cum arată cardurile după golire (doar `OpportunityCard.tsx:feeLine`).
- Prototipul din §6 nu tratează condițiile de poziție (`positions`) și capacitatea; ar trebui extins înainte de docs.
