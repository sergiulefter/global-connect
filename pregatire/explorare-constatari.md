# Constatări: ce ne stă în drum spre un produs util, funcțional și impresionant

Sesiunea 1 (explorare), 18–19 dec. 2026, `main` la `f772257`, date Neon v8, model local (Mac) cald.
Sursele: rapoartele din `pregatire/explorare/` (A înțelegere, B clasament, C Pitch, D date,
E interfață, F operare). K1–K5: cazurile cheie au fost rerulate de sesiunea 1 (comenzile sunt la
„Dovadă”); cifrele agregate (procente, numărători pe toate Anchor-ele) sunt ale agenților. K6–K7:
verificate în cod, în date și în ieșirile salvate, nu rerulate. K8–K9: verificate
în cod, în capturi și în configurare; numărătorile sunt ale agenților E și F. Unealta de urmărire: `pregatire/explorare/tools/trace.ts`
(instrucțiuni în `pregatire/explorare/00-brief-agenti.md` §3).

Cauzele sunt ordonate după impactul asupra utilității (predare §2, punctul 1).

---

## K1. Modelului îi lipsesc formele pentru jumătate din întrebările firești

**Ce explică:** Smiley și Connect-R (28 de persoane în loc de proiectele lor comune), „ce au făcut
împreună Delia și Smiley” (Smiley dispare, 11 colaboratori ai Deliei, spus cu încredere), „INNA și
Alex Velea” (eroare AI), „au cântat vreodată împreună?” (listă despre altcineva), „se potrivesc
împreună?” (căutare nouă), „păstrează-l pe al doilea…”, „înlocuiește-l pe cel extern”, „de ce sunt
ăștia trei împreună?”, „someone else instead of the first one” (rămâne **doar** primul), reviziile
de Pitch scrise în chat (golesc rezultatul), cererile cu două părți (una dispare tăcut).

**Cauza.** Interpret poate întoarce un singur lucru: un Query de căutare. Și din Query, modelului îi
sunt ascunse exact câmpurile care descriu fapte despre doi oameni și preferințele de legătură:
`queryInputSchema.omit({ pairHistory, projectFacts, connectionPreference, nonMusic, ideaConstraints })`
(`src/server/ai/interpret.ts:35`). Nu există nicio formă pentru: o operație pe ce e pe ecran
(selectează, înlocuiește, completează, evaluează, explică), o revizie de idee, un răspuns în două
părți. Serverul nu știe ce e pe ecran: primește doar textul și Query-ul curent
(`src/app/api-client.ts:48`, `src/app/app/page.tsx:453`); lista și selecția trăiesc doar în client.

Golul a fost umplut cu reguli pe text, în **trei straturi**:
1. client, `src/components/followUp.ts` (95 de linii): ordinale, „compară”, „păstrează/schimbă”;
   orice text care începe cu „păstrează/schimbă/înlocuiește” și nu se potrivește exact devine
   `clarify` și nu mai ajunge la server (blochează și „schimbă genul în pop”);
2. server înainte de model, `interpretCasting()` (`interpret.ts:286-307`): `pairQuestion`,
   `projectFactQuestion`, `outsideScope`, `namedPlacement`, `episodeQuestion`, `unsupportedRequest`
   și altele;
3. server după model: transformarea din `interpretedSchema` (`interpret.ts:120-260`), `checkScope`,
   `sameEpisodeLimit`.
Inventarul complet, cu PR-ul și testul fiecărei reguli: `pregatire/explorare/a-intelegere.md`,
„Inventarul regulilor pe text”. Ordin de mărime: ~1.245 de linii de regex pe formulări (~300
scrise pe întrebări din audit sau pe NIBIRU), ~570 de linii de logică de Query legitimă.

**Dovadă (reprodusă).**
- `npx tsx pregatire/explorare/tools/trace.ts "ce au facut impreuna INNA si Alex Velea"` →
  două apeluri la model; primul scrie `additionalTalentIds` (nepermis la fapte), al doilea e respins
  → `AiError: failed validation twice` (`tools/out-sinteza.txt`).
- „Ce au făcut împreună Delia și Smiley?” → retry-ul renunță la Smiley → 11 Talente care au lucrat
  cu Delia, fără avertisment (`tools/out-sinteza.txt`).
- „n ce proiecte au colaborat Smiley și Connect-R…” → `and(history withTalentId Smiley, history
  withTalentId Connect-R)` = 28 de Talente (`tools/out-sectiunea6.txt`).
- Cu „Î” și coada „și ce rol a avut fiecare”: `projectFactQuestion` refuză (`clarify`), pentru că
  `subjects()` cere exact „Nume” sau „Nume și Nume” (`interpretProjectFacts.ts:39-46`). Predarea §7.1
  spunea că primește răspuns factual: doar varianta scurtă.
- „Cine ar fi potrivit ca invitat la Testul Poligraf?” apoi „someone else instead of the first one”
  → modelul scrie `limit: 1` → pe ecran rămâne doar primul (`tools/out-sinteza.txt`).
- Agentul A: 9 din 9 continuări care se referă la ce e pe ecran eșuează; 33 de formulări ale acelorași
  6 întrebări factuale au trei soarte diferite (13 răspuns direct, 4 refuz, 10 la model unde perechile
  se pierd, 6 refuz `outsideScope`) (`a-intelegere.md` A3, A12).

**Cât de des.** Agentul A, 78 de ture noi formulate ca de un om de la Global: 29 corecte (37%),
17 parțial, 31 greșite sau refuzate. Unde modelul **are** formă, se descurcă: 15 din 15 întrebări de
casting cu Anchor corect, 6 din 9 rafinări de filtre corecte.

**Concluzia care schimbă ipoteza C1.** Modelul nu e veriga slabă la înțelegere. Veriga slabă e
**ce i se permite să scrie** și **ce i se spune despre ecran**. De aceea regulile pe formulări nu
converg: fiecare repară o frază, iar fraza următoare cade.

**Direcția de reparare.** Interpret întoarce o *cerere* dintr-o uniune mică și închisă de forme
(căutare, fapte despre unul sau doi oameni, operație pe ecran, refuz cu alternativă, clarificare),
iar clientul trimite o descriere compactă a ecranului (ordinea cardurilor, cardul selectat).
Serverul execută determinist; operațiile pe ecran există deja în `conversation-state.ts`
(`replaceMember`, `selectedQuery`). Detalii, costuri și variante: `pregatire/decizii.md` D1.

**Ce se poate șterge.** După ce modelul scrie formele: `followUp.ts`, `pairQuestion` (184),
`projectFactQuestion` (128), `namedPlacement`, `excludeFromSearch`, `splitPreference`,
`newExperienceQuestion`, `unsupportedRequest` ca regex, ramurile de nume din `checkScope`,
`groupCountProblems`, `projectParticipation`, lista de cuvinte din `normalizeCasting`, regulile
NIBIRU: ~1.000–1.200 de linii și ~150 de teste care fixează fraze.

---

## K2. Regulile de după model și retry-ul la temperatura 0 transformă răspunsuri bune în erori sau în răspunsuri greșite

**Ce explică:** refuzul la „Un featuring pentru MIRA, dar nu trap.”, „O idee de podcast cu Bordea și
cineva nou” (refuz), „poate un vlog” (tipul șters), brief-urile „brand + doi oameni” (eroare AI),
„unul cântăreț, ceilalți comedianți” (eroare după 25 s), „doar unul singur” (eroare),
„n-a apărut niciodată într-un podcast” → „n-a apărut la BigBro Podcast” (greșit, cu încredere).

**Cauza.** (1) Primul răspuns al modelului e des corect ca intenție, dar folosește un nume de câmp
pe care schema nu îl are (`excludeGenreIds` în 6 din 6 ture cu „fără/nu <gen>”, `history.genreIds`).
(2) Clientul face un singur retry cu mesajul de eroare (`modelClient.ts`, `callModel`), la temperatura 0.
La retry modelul fie repetă identic (eroare garantată), fie „repară” schimbând cererea: pierde o
persoană, alege un podcast din listă în loc de „orice podcast”, trece din `new` în `refine` cu
Talentul vechi. (3) Verificările de după model recitesc textul cu regex în loc să lucreze pe id-uri:
`checkScope` nu recunoaște „Bordea” ca nume (`interpretScope.ts:87-100`), `normalizeCasting` șterge
tipul dacă lipsește un cuvânt dintr-o listă fixă (`interpretScope.ts:137-140`), `groupCountProblems`
respinge reprezentări echivalente (`interpretGroups.ts:55-103`).

**Dovadă (reprodusă).** `npx tsx pregatire/explorare/tools/trace.ts "cu cine ar putea face inna o
piesa? prefer pe cineva cu care nu a mai lucrat" "Un featuring pentru MIRA, dar nu trap."` →
apelul 1: `mode new, tal_mira, roles featured, song, excludeGenreIds [gen_trap]` (corect ca intenție,
câmp inexistent); apelul 2: `mode refine, resultType ideas, additionalTalentIds [tal_inna]`;
`checkScope` → refuz `one_talent`, exact mesajul văzut de Alex (`tools/out-sinteza-mira.txt`).
Ipoteza din predare („checkScope a refuzat”) e confirmată, dar cauza reală e lanțul
câmp inventat → retry → schimbarea cererii.

**Cât de des.** Agentul A, 81 de ture cu model: 16 cu retry (~20%), 6 terminate în eroare AI (~7%).
Retry-ul dublează timpul: mediana 5,4 s, p90 11,7 s, maxim 25 s.

**Reproductibilitate.** La temperatura 0 ieșirea e identică byte cu byte în rulări repetate (A, 4
întrebări × 3). Diferențele față de ce a văzut Alex vin din context (căutarea de pe ecran) și din
prompt (data, listele), nu din eșantionare. Consecință: un scenariu de demo care merge azi merge
identic până se schimbă data sau datele; după orice lot nou sau trecerea la altă zi, scenariile se
re-rulează. „Încearcă din nou” de pe ecran nu ajută niciodată.

**Direcția de reparare.** Formele complete din K1 elimină majoritatea retry-urilor. Pentru restul:
prescurtările pe care modelul le folosește constant (`excludeGenreIds`) se acceptă și se traduc
determinist; verificările de după model lucrează pe id-uri și aliasuri din date, nu pe regex;
un retry nu are voie să schimbe entitățile numite sau tipul cererii (altfel: clarificare);
conflictele de reguli cunoscute (de ex. Segment Anchor + grupuri, `query-spec.md` regula 3) se
degradează determinist, cu avertisment, în loc de retry.

---

## K3. Cerințele care nu încap în Query dispar fără niciun semn, iar omul nu vede ce s-a înțeles

**Ce explică:** „vară” pierdut, „gătit” pierdut, „toamnă” pierdut, „buget mic” → `budget: 0`,
„liber în august” → august 2026 (lună trecută), „și dacă e pe TikTok?” adaugă în loc să înlocuiască,
„artiști pe rap” → Skill-ul „freestyle rap” (1 rezultat), „Am nevoie de cineva…” → grupuri de 2.

**Cauza.** Query-ul nu are câmp pentru sezon, temă sau ton, iar Interpret nu are un canal pentru
„am înțeles, dar nu pot filtra după asta”: `unverified` pune căutarea pe pauză, deci modelul îl
evită. Interfața nu arată într-o propoziție ce s-a înțeles, deci substituțiile trec neobservate.
Default-uri ascunse: fără Anchor, `resultType` implicit e `groups`; `individualCasting`
(`interpretConditions.ts:11-19`) ar trebui să-l facă `people`, dar regex-ul `\bcine\b` nu prinde
„cineva” (contrar `ai.md:136-137`).

**Dovadă (reprodusă).** `trace.ts "Am nevoie de cineva pentru o campanie de vară"` → model:
`{"projectType":"brand_campaign"}` → Engine: `rank groups`, 10 perechi (`tools/out-sinteza.txt`).
Restul: `a-intelegere.md` A4, A9, A11, A13.

**Direcția de reparare.** Câmp de ieșire `notApplied: string[]` (cuvintele exacte care n-au intrat
în căutare), afișat ca o linie scurtă („Nu pot filtra după «vară»”) și dat Pitch-ului ca brief.
O linie „Am înțeles: …” deasupra fiecărui răspuns, generată determinist din cerere, nu de model.
`resultType` obligatoriu în forma de cerere (fără default ascuns). Lunile fără an = următoarea apariție.

---

## K4. Clasamentul nu poate fi apărat într-o ședință

**Ce explică:** egalitatea pe primul loc și „ordinea lor nu contează”, „Din casă” ca motiv principal,
„Legătură 20/20” pentru oameni care n-au lucrat niciodată împreună, DOMINO (producător, 2K) primul
pentru o piesă cu INNA, avertismentul repetat pe toate cardurile, „Compatibilitate 66” pentru o
pereche aleasă de om, favorizarea reach-ului mare la întrebări vagi.

**Cauza.** Scorul e construit astfel încât nu poate discrimina și răsplătește lucruri pe care un om
de casting nu le-ar apăra:
- o componentă care „nu se aplică” dă 0,5 × maxim **tuturor** (`engine.md:146-148`): 19 din 100 de
  puncte identice la toți (skills 8, roles 8, experience 3) în 118 din 118 căutări pornite de la o persoană;
- modul implicit Discovery dă unui colaborator comun 1 și unei colaborări directe 0,6 din punctele de
  legătură (`engine.md:176-182`): nr. 1 a lucrat direct cu Anchor-ul doar în 2 din 118 căutări, iar
  714 din 808 colaboratori direcți (88%) sunt în afara top 10; Delia + The Motans ar avea 72 fără
  creditele comune și au 66 cu ele;
- 61% din diferențele de scor la Talent Anchor vin din etichete puse de mână (segmente, genuri,
  platforme), 33% din credite; la Genre Anchor 100% din diferențe vin din „Din casă”;
- `reach_gap` se declanșează la orice raport de reach peste 10× (`risks.ts:85-86`, `engine.md:323`):
  30% din perechi, 10 din 10 carduri la INNA.

**Dovadă.** Agentul B, Engine rulat pe toate Anchor-ele din Neon v8 (`b-clasament.md` B1–B12,
`tools/b-ties.ts`): egalitate pe locul 1 în **53 din 118** căutări pornite de la o persoană,
51/118 la grupuri de 2, 19/32 la Projects, 11/12 la Genre, 10/10 fără Anchor.
Reprodus personal: regulile 0,5 și Discovery în `engine.md`; `reach_gap` în `risks.ts:85-86`;
egalități pe locul 1 în rulările mele (3 la 59, 3 la 83, 3–4 la 83–84 la MIRA).
Golirea valorilor demo, simulată în memorie: clasamentele rămân identice (nr. 1 schimbat în 0
căutări), deci scorul nici măcar nu folosește valorile inventate; doar „campanie de vară” se
sprijinea integral pe campaniile fictive (B13).

**Direcția de reparare.** Lista devine „candidați eligibili, fiecare cu 2–3 argumente din credite”,
cu criteriul de ordine scris deasupra („Ordonat după: emisiuni la care a fost invitat, legătura cu
gazda, ultima apariție”). Eligibilitatea de azi rămâne neatinsă (e corectă). Prototip rulat personal:
`npx tsx pregatire/explorare/tools/b-argumente.ts` dă un singur nr. 1 în Q1–Q3 și argumente
verificabile, de ex. „Alina Eremia: 7 piese pop/dance ca artist, ultima mar. 2026; producători comuni
cu INNA: Marcel Botezan, Sebastian Barac, SICKOTOY; pe același afiș la Beach, Please! 2025 (nu e
colaborare)”. Decizia: `pregatire/decizii.md` D2.

**Ce se poate șterge.** `values.ts`, `profiles.ts`, `fraction.ts`, `scorePerson.ts`, `scoreGroup.ts`,
`scoreProjectGroup.ts`, partea de scor din `pairs.ts`; în UI `compare.ts` (`whyFirst`, `edgeOf`),
`ScoreMark.tsx`, propozițiile de Reasons; ~1.300 de linii de cod și o parte din ~1.550 de linii de
teste. Câmpurile Query `profile`, `goal`, `connectionPreference` devin inutile.

---

## K5. Refuzurile nu spun de ce și nu oferă nimic

**Ce explică:** „Rezultatele sunt de la căutarea anterioară. Nu pot răspunde la asta. Încearcă
«Cine s-ar potrivi ca invitat la Testul Poligraf?»” la „plan de campanie” și la „cât costă INNA”;
`clarify` care vorbește de „un singur proiect” când problema e un nume; contradicția „nu pot spune
cât costă INNA” cu onorariul demonstrativ de pe cardul ei.

**Cauza.** Toate refuzurile trec prin `refusal(question, reason?)` (`interpretScope.ts:10`) cu un
`reason` din 9 valori fixe (`src/shared/api.ts:91`) sau fără motiv; textul și exemplul sunt fixe în
`messages/*.json`. Refuzul nu poartă nici ce s-a înțeles, nici o alternativă. Pagina pune prefixul
„Rezultatele sunt de la căutarea anterioară” **înaintea** motivului ori de câte ori există o căutare
pe ecran (`src/app/app/page.tsx:663-665`). Refuzurile vin din cel puțin 6 locuri (regex înainte de
model, modelul, transformarea schemei, `checkScope`, `sameEpisodeLimit`, clientul).

**Dovadă.** Reprodus: `trace.ts "Fă-mi un plan de campanie."` și `"cat costa inna"` → `outsideScope`,
fără `reason` (`tools/out-sectiunea6.txt`). Inventarul refuzurilor: `a-intelegere.md`, „Refuzurile (C2)”.

**Direcția de reparare.** Refuzul devine una din formele cererii: `reason` + `nearest` (o cerere
validă, deja interpretată, pe care omul o rulează cu un buton). Exemple: „cât costă INNA” →
„Onorariile nu sunt în date. Vezi colaborările INNA”; „e mai bun Selly sau Micutzu?” → comparația
celor doi. Prefixul devine o etichetă discretă pe cardurile vechi. `clarify` se desparte pe cauze
(nume ambiguu cu opțiunile, persoană negăsită, formulare neînțeleasă).

---

## K6. Datele: inventat atașat de oameni reali, discografii subțiri, titluri brute

**Ce explică:** onorariul demonstrativ de pe cardul INNA în timp ce „cât costă INNA” e refuzat; „campanie de vară”
care se sprijină pe campanii care n-au existat; „Delia · Piese (5)” care arată ca date incomplete;
titluri ca „SMILEY vs. ALEX VELEA vs. CONNECT-R: TESTUL POLIGRAF (Detectorul de Minciuni)”;
BRomania „Regizor”.

**Cauza și dovada** (`pregatire/explorare/d-date.md`, verificat personal unde e marcat):
1. **Valori inventate:** 36 Fees, 18 bugete, 5 indisponibilități, 4 exclusivități, 0 restricții,
   5 proiecte propuse pentru 2027, 10 branduri fictive cu 10 campanii; toate marcate
   „Demonstration value” în `source`. Cele 11 Open Roles **nu** au marker.
2. **Cel mai grav: fiecare campanie fictivă are un Talent real creditat** (Selly, INNA, Smiley,
   Antonia...). Verificat: INNA și Smiley au câte un credit `brand_campaign`. În fața celor de la
   Global, lista factuală a unui artist ar arăta o colaborare care n-a existat. În plus, campaniile
   dau puncte la `experience` pentru `brand_campaign`: fără ele, scorurile la „campanie” scad de la 59
   la 49 și se schimbă topul (D2). Proiectele propuse apar primele la „proiecte potrivite” („Concert
   de primăvară” e nr. 1 la Smiley și Delia).
3. **Fees, bugetele, calendarul și exclusivitățile nu intră în scor** (B13, D): pasul 1 din demo dă
   aceleași scoruri cu și fără ele. Golirea lor nu repară și nu strică clasamentul; scoate doar
   riscurile `over_budget`, `fee_missing` și ascunderile pentru indisponibilitate.
4. **Golirea are un cost tehnic precis** (D, pe o copie `git archive`): cu tot golit pică 60 de teste
   în 25 de fișiere. Brandurile se pot șterge doar împreună cu `brandCategories`, altfel
   `loadDataset` refuză (Graph rule 1) și pică 55 de suite. Promptul Interpret se schimbă (lista
   Brands și proiectele), deci se re-încălzește pe Mac (regula 17).
5. **Acoperirea e a unui graf de colaborări, nu a unor discografii.** Verificat personal: INNA 9 credite
   muzicale (Wikipedia: 49–65 de single-uri), Delia 5, Smiley 3, Connect-R 2. Lidia Buble și Vescan
   lipsesc. Global Records are 25 de Talente (media 10,8 credite), GTU 30 (9,1), externi 63 (5,1).
   26 din 118 Talente au ≤ 2 credite (B).
6. **Titluri brute:** 54 din 97 de episoade și 23 din 94 de videoclipuri, 29 din 34 de episoade de
   Testul Poligraf (21 cu nume ALL CAPS).
7. **Tipuri:** un singur tip pe persoană; BRomania „Regizor” deși e vlogger/host cu 873K.
8. **Reach** = abonații canalului YouTube propriu, observat la 12–13 dec. 2026; slab pentru artiști
   non-YouTube și producători (DOMINO 2K e corect pentru `@domino.official`, dar nerelevant).
9. **Global Talent United vs WBT:** „WBT” apare doar în predare; GTU e în `divisions.json`, în 35 de
   bio-uri și în `interpretPrompt.ts:77`. Nicio sursă găsită nu confirmă schimbarea.
10. **Corectură la Faza 0:** `data/seed` și Neon v8 au **același conținut**; hash-ul promptului diferea
    doar din ordinea rândurilor (`readStore` sortează după id). Verificat:
    `npx tsx pregatire/explorare/tools/sinteza-seed-ordine.ts` → seed sortat `de339ddf0617` = Neon.
    Efect secundar mic: testele construiesc promptul din seed nesortat, deci alt prompt decât producția.

**Direcția de reparare.** Golirea din decizia echipei (predare §5.2), cu brandurile și categoriile
lor, cu campaniile **și creditele lor de pe Talentele reale**, cu cele 5 proiecte propuse; docs
întâi (`dataset-template.md`, `data-model.md` Graph rule 1), apoi seed, teste și Neon. Atenție:
`db:import` refuză azi corecțiile și ștergerile (verificat în `import.ts` și `cumulative.ts`), deci cere o
opțiune nouă (D4, punctul 6). Normalizarea titlurilor de la Testul Poligraf și a celor „Official Video” (~41) printr-un
script verificat de om. Completarea discografiilor pentru artiștii din scenariile de demo (prioritatea 1:
INNA, Delia, Smiley, Alex Velea, Connect-R; D estimează 25–35 de ore-om pentru prioritățile 1 și 2):
decizie pentru om (`decizii.md` D5), pentru că predarea §10 exclude „loturi doar pentru acoperire”.

---

## K7. Pitch-ul e sigur la fapte, dar nu argumentează și se repetă

**Ce explică:** „Umbre pe perete” / oglinzi la Delia + The Motans, „recastifică”, idei
interschimbabile între grupuri, „mai amuzant” care se pierde la următoarea cerere, eroarea la
„pentru un public mai tânăr”.

**Cauza și dovada** (`pregatire/explorare/c-pitch.md`, 63 de cereri calde pe 18 și 19 dec.):
1. **Promptul îi interzice să spună „de ce ei”.** Verificat în cod: regula 7 din
   `src/server/ai/pitchPrompt.ts` („Do not repeat why the people fit: the interface shows it”) și
   `src/server/ai/pitchFacts.ts:186` („Skip discussion of audiences, genres, chemistry…”). Rezultat:
   în niciun text final nu apare un credit trecut („Rămâi”, „Weekend”), deși faptele îl conțin.
2. **Ideile vin din tipare fixe.** „Altă idee” combină la întâmplare un loc și un obiect dintr-o listă
   (`src/server/ai/pitchDirection.ts:6-25`, verificat). „Scenariul de la Ora
   Fixă” apare la două grupuri diferite, în ambele zile; videoclipul Delia + The Motans are oglindă sau reflexie
   în toate Pitch-urile noi.
3. **Limba:** ~1 text din 5 are o greșeală vizibilă, niciuna prinsă. Găsite în ieșirile salvate: „malta de
   nisip” (recurentă), „ritmul comică”, „intrația”, „ultima cuvânt”. Anglicismele vin din
   etichetele de date.
4. **Reviziile** recunosc doar un vocabular fix (`pitchConstraints.ts`): „pentru un public mai tânăr”
   devine o cerință de public în scenă și eșuează de două ori; „mai puțin cântat” = „include cântat”;
   „mai amuzant” nu se păstrează pe lanț.
5. **Datele fictive ajung în Pitch** (campanii fictive ca „selected projects”).

**Ce e bun și rămâne:** 0 sume, cifre sau colaborări inventate în 62 de texte; separarea faptelor de
idee; timpii (median 3,9 s cu lista de formate, 2,1 s fără ea; revizie 4,2 s).

**Direcția de reparare.** Pitch-ul primește argumentele din credite (D2) și spune în 1–2 propoziții
„de ce ei”, cu titluri verificate determinist; „Altă idee” fără lista de decoruri; cererile
nerecunoscute se păstrează pe lanț ca text, nu ca regulă; lista de formate doar la cerere (−2 s).
Orice schimbare a promptului: docs întâi (`ai.md` Job 3) și regula 17.

**Ce se poate șterge:** aproape tot `pitchDirection.ts`, ~120–150 de linii de regex-uri punctuale
din validări (~480 de linii de reguli pe text în total, 2 retry-uri din 63 de cereri).

---

## K8. Ecranul arată tot ce produce motorul, în termenii din docs

**Ce explică:** „prea mult text, fără ierarhie”, „nu știi unde să apeși”, „+5”, „?1”, „Versiunea
datelor 8”, „Profil de punctaj”, Globul care „ajută rar”, refuzul pe care nu-l observi.

**Cauza și dovada** (`pregatire/explorare/e-interfata.md`; verificat personal în cod și în capturile
din `pregatire/explorare/e-capturi/`):
1. **Răspunsul e îngropat.** Înainte de primul rezultat sunt titlul, versiunea datelor, profilul de
   punctaj, chip-urile și „Obiectiv” (`src/app/app/page.tsx:703-788`). La 1440 px primul card începe la
   ~44% din înălțime (`inna-1440.png`), la 375 px la ~55%, cu „Detalii” sub pliu (`inna-375.png`).
2. **Zgomotul vine din Engine și se afișează nefiltrat.** Pe 86 de carduri din 10 căutări tipice (E):
   „?N” pe 86 din 86, `reach_gap` în 31 din 33 de riscuri, „Onorariu necunoscut” pe 47. Primul card de la
   INNA spune „Egal cu DOMINO la fiecare parte: ordinea lor nu contează” (verificat în captură).
   Sunt aceleași cauze ca la K4 și K6.
3. **Etichetele sunt termenii din glosar.** Inventar cu cheia exactă și textul propus:
   `e-interfata.md` §2. „Gen” are 4 sensuri; `i18n.md` cere „People”, ecranul spune „Talente”.
4. **„Detalii” selectează pe ascuns.** `openDetail` setează și `pinnedId` (`page.tsx:266-267`), deci
   apare bara „Exclude” fără ca omul să fi ales ceva. Contează și pentru K1: selecția e contextul
   continuărilor, deci trebuie să fie explicită.
5. **Refuzul nu intră în conversație**: e o linie de status lângă casetă, fără întrebarea omului și
   fără butoane (`page.tsx:456-458`).
6. **Globul stă pe loc în Ask.** Rotirea cere `decorative` (`globe-camera.ts:73`), iar pagina trimite
   `decorative={false}` (`page.tsx:868`). În cele 5–8 s de așteptare nu se mișcă nimic pe Glob. Animațiile
   dorite (`diveTo`, `glow`, `named`) există deja, dar doar pe landing (`LandingGlobe.tsx`).

**Unde ajută Globul:** când desenează o legătură concretă (detalii, idee cu nume fixe, grupuri).
**Unde e decor:** liste factuale, refuz, pauză; la „Pe ce piese apare Delia?” nu evidențiază nimic.

**Direcția de reparare.** Cardul minim (cine, 2–3 fapte, ce urmează) și un antet de o propoziție;
restul în „Detalii” sau scos. Tabelul pe tip de răspuns: `pregatire/contract.md`. Pașii:
`pregatire/plan-frontend.md`.

**Ce se poate șterge:** `compare.ts`, `ScoreMark.tsx`, `FirstCardSurface.tsx`, `CheckLine`, blocul
„Obiectiv”, ~20 de chei din `messages/` (cele legate de scor, doar cu D2 = B).

---

## K9. Demo-ul depinde de un singur Mac de acasă, iar unele docs descriu alt moment

**Ce explică:** erorile AI în timpul unei întrebări, primul răspuns foarte lent după pauză, teama
„AI-ul cade în prezentare”.

**Cauza și dovada** (`pregatire/explorare/f-operare.md`; verificat personal unde e marcat):
1. **Lanț fără rezervă:** Mac acasă → Tailscale Funnel → model. Proxy-ul „hosted” de pe laptop e un
   CLI, 10–50 s pe apel, deci nu e o rezervă. Nu există nicio măsurătoare pe un furnizor real
   (`models.md`, tabelul „Record the results” e gol).
2. **Ecranul nu știe dacă modelul e cald.** `src/app/app/layout.tsx` apelează `/api/ai/prepare` și
   ignoră răspunsul; `/api/ai/status` nu e folosit nicăieri în interfață (verificat).
3. **Laptopul nu e configurat pentru Mac-ul gestionat:** `LOCAL_MODEL_MANAGER` lipsește din `.env.local`,
   iar `AI_TIMEOUT_MS` e 90000 acolo, 30000 în `models.md:129`, 20000 în cod (verificat).
4. **Timeout pe apel, nu pe întrebare**, și nicio anulare din client (F).
5. **Latența** (F, 135 de ture): un apel cald are mediana de 5,1 s; cu retry, 11 s. 20% din ture au retry.
   Reducerea retry-urilor (K1, K2) e cea mai mare îmbunătățire de viteză disponibilă.
6. **Promptul se schimbă la miezul nopții** (data). Pe 19 dec. prima pregătire după miezul nopții a durat
   ~32 s (F). Deci în ziua demo-ului promptul se pregătește din nou.
7. **Docs rămase de la concurs:** `demo-script.md` e legat de 13 decembrie 2026 („luna viitoare” =
   ianuarie 2027) și de valori inventate (Fee, Budget, Brizzo Fizz); `risks.md` și `models.md`
   („At the venue”) la fel. Baza Docker locală are schema veche (fără `talents.gender`).
8. **Docs care se contrazic** (regula din `AGENTS.md` cere decizia omului): vezi `decizii.md` D6.
9. **Testele apără fraze:** din 344 de teste `interpret*`, 136 verifică o regulă pe text fără model și
   108 un răspuns scriptat al modelului (F). Pentru intenții există suita live `test:catalogue`,
   care dă 99–100 din 100 pe întrebările ei, dar nu acoperă formulările libere și ecranul.

**Direcția de reparare.** Timeout total pe întrebare, stare „se încălzește” vizibilă, un furnizor
hosted real repetat o dată pe scenariile de demo, o listă de verificare pentru ziua demo-ului, docs
aduse la zi. Decizia: `decizii.md` D3.

---

## Verdictul ipotezelor din predare §8

| Ipoteza | Verdict | Nuanța care schimbă planul |
|---|---|---|
| C1. Înțelegerea e fragilă | **Confirmată, cu altă cauză** | Nu modelul e fragil, ci ce are voie să scrie (K1) și ce i se strică după (K2). Conversația ține minte filtrele, nu lista și selecția de pe ecran |
| C2. Refuzurile nu ajută | **Confirmată** | Refuzul nu transportă motivul și nici o alternativă (K5); în plus nu apare în conversație (K8) |
| C3. Clasamentul nu convinge | **Confirmată parțial** | Vine din etichete editoriale și din felul în care se dau punctele, nu din valorile demo: golirea lor lasă clasamentele neschimbate, cu excepția întrebărilor despre campanii și a listelor de proiecte (K4, K6) |
| C4. Prezentarea e zgomotoasă | **Confirmată** | Jumătate din zgomot e generat în Engine (riscuri, necunoscute, egalități), deci nu se repară doar din interfață (K8) |

Nou față de predare: cerințele pierdute fără semn (K3), campaniile fictive creditate pe artiști reali
(K6), Pitch-ul căruia i se interzice să spună „de ce ei” (K7), lipsa unei rezerve pentru model (K9).

---

## Scenarii de demo propuse

Rulate pe 19 dec. pe modelul cald și Neon v8
(`tools/demo-scenarii.json` → `tools/out-demo-scenarii.txt`). Toate pe artiști și emisiuni reale.

| # | Conversația | Azi | Ce trebuie reparat (pas) |
|---|---|---|---|
| 1. Memoria colaborărilor | „Cu cine a lucrat Alex Velea?” → „Ce au făcut împreună Smiley și Alex Velea?” | Prima: 43 de persoane, corect, dar alfabetic. A doua: **eroare AI după 16 s**. Datele sunt foarte bune: „Combinația”, Testul Poligraf, Fain & Simplu #292, filmul „Vacanță all inclusive”; festivalurile apar separat | B3 (fapte despre doi oameni), B2 (titluri), B6 (ordinea listei) |
| 2. Cine și de ce | „Cine ar merge ca invitat la Testul Poligraf și de ce?” → „doar oameni care au mai fost invitați la podcasturi” | Înțelese corect ambele; răspunsul e „iRaffael 77” cu 8 rânduri de puncte, iar rafinarea dă aceeași listă | B6 (argumente din credite), F3 (cardul) |
| 3. Schimbă unul, păstrează restul | „Vreau doi invitați care nu au mai lucrat împreună, pentru Testul Poligraf” → „schimbă al doilea nume și păstrează restul” → „se potrivesc împreună?” | Prima merge. A doua: **refuz** („Selectează o variantă din listă”). A treia (rulată după „o echipă de trei pentru o serie de comedie”): aceeași căutare, din nou | B5 (ecranul), F5 |
| 4. Ideea | „O idee de videoclip pentru Delia și The Motans” → „mai amuzant” | Merge; arată „66”, Pitch-ul nu citează „Rămâi” și „Weekend”, iar „mai amuzant” scris în chat devine filtru | B7, B5 (`revise`), F3 |

De rezervă: „Cu cine ar putea face INNA o piesă, cineva cu care nu a mai lucrat?” → „doar artiști, fără
producători”. Ambele sunt înțelese corect azi; ordinea are nevoie de B6, iar INNA de mai multe piese (D5).

**De evitat în demo:** campaniile (fără campanii reale nu există dovezi), onorariile, „cel mai
popular”. Disponibilitatea se arată prin Edit, cu o dată dată pe loc de cei de la Global; întrebarea
trebuie să conțină o perioadă, altfel indisponibilitatea nu ascunde pe nimeni (B14 din raportul B).

**Regula de acceptare a unui scenariu:** 5 formulări diferite ale fiecărei ture, inclusiv fără
diacritice și cu o greșeală de tastare, dau același tip de răspuns, fără eroare și fără refuz; apoi
conversația întreagă trece de 3 ori la rând pe configurația din ziua demo-ului.
