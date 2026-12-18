# A. Înțelegerea intenției și conversația

Agent A, 18 dec. 2026, `main` la `f772257`, date Neon v8, model local (Mac) cald prin `trace.ts --prepare`.
Ieșirile brute: `pregatire/explorare/tools/out-a*.txt`.

## Probleme

### A1. „Ce au făcut împreună X și Y” pierde a doua persoană sau cade cu eroare
- Simptom: „ce au făcut împreună Delia și Smiley?” întoarce 11 Talente care au lucrat cu Delia (Smiley dispare, fără avertisment). „What did Antonia and Alex Velea do together?” întoarce 35 de Talente care au lucrat cu Antonia. „ce au facut impreuna INNA si Alex Velea” se termină cu `AiError: The model's answer failed validation twice` (omul vede o eroare AI). Toate trei sunt întrebarea centrală a produsului („memoria colaborărilor”).
- Cauză: modelul nu poate scrie `projectFacts` (`src/server/ai/interpret.ts:35`, `queryInputSchema.omit({ ..., projectFacts: true, ... })`), iar Query-ul de fapte pe `condition.history` nu are formă pentru „proiectele comune ale lui A și B”: `withTalentId` e un singur id. Modelul încearcă `additionalTalentIds` (nu e permis la facts), e respins, la retry renunță la a doua persoană. Ruta corectă există doar pe regex: `projectFactQuestion` (`src/server/ai/interpretProjectFacts.ts:77`, `joint` cere textul să înceapă cu „au colaborat / au lucrat împreună”), deci „ce au făcut împreună” nu e prinsă.
- Dovadă: `out-a-cazuri1.txt`, primele două întrebări și „What did Antonia...”; primul răspuns al modelului are `"additionalTalentIds": ["tal_smiley"]`, al doilea `withTalentId: tal_delia` singur. (`npx tsx pregatire/explorare/tools/trace.ts --file pregatire/explorare/tools/a-cazuri1.json`)
- Cât de des: la orice formulare a întrebării „ce au făcut A și B” care nu începe exact ca în regex. 3 din 3 formulări noi încercate au eșuat (două răspunsuri greșite, o eroare).
- Direcția de reparare: modelul trebuie să poată cere direct forma „proiectele comune ale lui A și B” (`projectFacts` cu `talentId`, `withTalentId`, `kind`, perioadă). Regex-ul devine inutil.
- Ce cod se poate șterge: `projectFactQuestion` (128 de linii) și testele care verifică „fără apel la model” pe formulări exacte (`interpretProjectFacts.test.ts`, 12 teste), după ce modelul scrie `projectFacts`.
- Legătură: confirmă C1 (cel mai clar caz: forma lipsește din ce poate scrie modelul).

### A2. Întrebarea da/nu „au cântat vreodată împreună?” devine o listă despre altcineva
- Simptom: „Smiley și Alex Velea au cântat vreodată împreună?” întoarce „7 Talente care au cântat cu Alex Velea” (printre ele Smiley). Omul voia da/nu cu piesa ca dovadă.
- Cauză: aceeași lipsă de formă ca la A1; modelul a scris JSON cu cheia `withTalentId` de două ori (`tal_smiley`, apoi `tal_alex_velea`), parserul a păstrat ultima.
- Dovadă: `out-a-cazuri1.txt`, al doilea apel la model: `{"history":{"withTalentId":"tal_smiley",...,"withTalentId":"tal_alex_velea"}}`.
- Cât de des: orice întrebare de verificare a unei perechi.
- Direcția de reparare: `projectFacts` (kind `songs`) pentru pereche; răspunsul „Da, 1 piesă: ...” sau „Nu am găsit credite comune”.
- Ce cod se poate șterge: ca la A1.
- Legătură: confirmă C1.

### A3. Continuările despre ce e pe ecran nu au drum: fie „clarify”, fie refuz, fie o căutare greșită
- Simptom (toate pe conversații reale, în ordinea predării):
  - „păstrează-l pe al doilea și găsește-i doi parteneri” (după 3 persoane sau 10 invitați): parserul din client întoarce `clarify` → „Selectează o variantă din listă, apoi alege ce vrei să schimbi.”
  - „înlocuiește-l doar pe cel extern” (după grupuri de 3 la A fost o Glumă): `clarify`.
  - „de ce sunt ăștia trei împreună?”: modelul scrie `{"outOfScope":true}` → „Rezultatele sunt de la căutarea anterioară. Nu pot răspunde la asta. Încearcă «Cine s-ar potrivi ca invitat la Testul Poligraf?»”.
  - „se potrivesc împreună?” (după grupuri de 2 comedianți): două apeluri la model, Query identic → același ecran; în pagină apare `chat.unchanged` („Filtrele au rămas la fel...”).
  - „someone else instead of the first one” (după 10 invitați la BigBro): modelul scrie `limit: 1` → pe ecran rămâne **doar** primul (Cătălin Bordea). Opusul cererii.
  - „altcineva în locul lui Smiley” (Smiley nu era în listă): `excludeTalentIds: [tal_smiley]`, lista nu se schimbă, fără să spună că Smiley nu era acolo.
- Cauză: serverul nu știe ce e pe ecran. `interpret()` primește doar textul și Query-ul curent (`src/app/api-client.ts:47`, `src/app/app/page.tsx:452`); lista afișată, cardul selectat (`pinned`) și ordinea există doar în client (`src/components/useConversation.ts`, `conversation-state.ts`). Singurele continuări pe listă sunt în `src/components/followUp.ts` (regex: „al doilea”, „compară 1 cu 2”, „păstrează X schimbă Y”, „idee cu cei doi”). Orice altă formulare ajunge la model, care vede doar filtrele și nu are cum să refere „al doilea” sau „cel extern”; în plus, `product.md` §8 scoate explicit din scope „a free chat about the results”.
- Dovadă: `out-a-cazuri1.txt` (conversațiile BigBro, A fost o Glumă, comedianți, „care 3 persoane”, englezele). `followUp.ts:64-82` (`replacement` cere „schimbă/înlocuiește” + nume sau ordinal exact; „cel extern” nu e rezolvabil). `docs/02-ui/screens/ask.md:181-182`: „For other questions, Interpret receives only the current Query and new text.”
- Cât de des: 9 din 9 continuări care se referă la ce e pe ecran au eșuat (8 greșite sau refuzate, 1 parțială; rândurile 16, 17, 19, 24, 26, 28, 29, 30, 33 din tabelul turelor). Au mers doar rafinările de filtre („doar cei din casă”, „only in-house ones”, „fără trap”).
- Direcția de reparare: clientul trimite la server o descriere compactă a ecranului (ordinea id-urilor afișate cu numele, cardul selectat, tipul rezultatului) și Interpret poate întoarce o operație pe ecran: `select`, `replace_member(card, member, criteriu)`, `keep_and_complete(member, groupSize)`, `evaluate_selection(ids)`, `explain(card)`. Serverul le transformă determinist în Query (codul există deja: `replaceMember`, `selectedQuery` din `conversation-state.ts`). „De ce” se răspunde din Reasons ale cardului, fără model.
- Ce cod se poate șterge: `followUp.ts` (95 de linii regex) devine o rută de rezervă pentru AI Switch off sau dispare; regula `selection` din `unsupportedRequest` (`interpretSafeguards.ts:60-62`).
- Legătură: confirmă C1 (punctul „ține conversația minte ce e pe ecran?”: nu, prin design).

### A4. „Și dacă e pe TikTok?” adaugă în loc să înlocuiască, iar rezultatul nu se schimbă
- Simptom: după „emisiune nouă de gătit pe YouTube”, „și dacă e pe TikTok?” → `platforms: ["youtube","tiktok"]`; aceleași 10 persoane, 8 la egalitate pe 59. „gătit” dispăruse deja la prima întrebare, fără avertisment.
- Cauză: modelul nu are o regulă pentru „și dacă” (ipoteză = înlocuire); Platforma contează puțin în scor (3/5 puncte la toți), deci schimbarea e invizibilă. Nu există un Skill sau Genre „gătit”, iar cuvântul nu ajunge în `unverified`.
- Dovadă: `out-a-cazuri1.txt`, conversația „emisiune nouă de gătit”.
- Cât de des: orice cerință fără câmp în Query (anotimp, „gătit”, „vară”, „corporate”) se pierde tăcut; vezi și A9.
- Direcția de reparare: Interpret raportează cuvintele pe care nu le-a putut pune în Query (`ignored`/`unverified` ca avertisment, nu ca pauză), iar interfața le arată: „Nu am filtru pentru «gătit»”.
- Ce cod se poate șterge: nimic.
- Legătură: confirmă C1, nou ca mecanism (pierdere tăcută).

### A5. Parserul din client blochează formulări normale înainte să ajungă la model
- Simptom: pe un ecran cu grupuri de 3 (al doilea card selectat), `followUp()` întoarce `clarify` („Selectează o variantă din listă, apoi alege ce vrei să schimbi.”) pentru: „schimbă genul în pop” (o simplă schimbare de filtru), „păstrează-i pe primii doi și schimbă-l pe al treilea”, „înlocuiește-l pe George Tănase cu cineva care cântă”, „păstrează-l pe al doilea și găsește-i doi parteneri”, „înlocuiește-l doar pe cel extern”. Trec în schimb la server, unde modelul nu le poate rezolva: „o iau pe a doua”, „mă duc pe varianta 2”, „compară-i pe primii doi”, „care e diferența între 1 și 2?”, „o idee pentru grupul ăsta”, „propune un videoclip cu cei trei”.
- Cauză: `src/components/followUp.ts:64` — orice text care începe cu „păstrează / schimbă / înlocuiește / keep / replace / change” e considerat comandă de înlocuire; dacă nu se potrivește exact (`:79`, `:65` are o listă fixă de câmpuri exceptate, fără „genul”), întoarce `clarify` și nu mai trimite nimic la server. Restul recunoașterii e pe ordinale și verbe fixe (`:43`, `:53`).
- Dovadă: `npx tsx pregatire/explorare/tools/a-followup.ts` (date seed, fără model): 5 `clarify` false, 6 trimise la server fără șansă de reușită, 9 recunoscute corect din 23.
- Cât de des: orice continuare formulată altfel decât în `conversation.test.ts`.
- Direcția de reparare: aceeași ca la A3 (operațiile pe ecran le alege Interpret, cu ecranul în mesaj); clientul păstrează doar butoanele (Selectează, Compară, Schimbă) ca drum fără AI.
- Ce cod se poate șterge: `followUp.ts` integral, dacă Interpret primește ecranul; altfel cel puțin `clarify` pe prefix (`:64-82`).
- Legătură: confirmă C1 (al treilea strat de reguli, cel mai puțin vizibil).

### A6. Reguli de după model strică răspunsuri corecte ale modelului
- Simptom 1: „O idee de podcast cu Bordea și cineva nou” → refuz `one_talent` („Numește până la trei persoane...”), deși modelul a scris corect `ideas`, Anchor `tal_catalin_bordea`, `video_series`.
- Cauză 1: `checkScope` (`src/server/ai/interpretScope.ts:93`) cere ca fiecare Talent fix să fie „numit” în text după `talentMentions` (`interpretNames.ts:20`), care recunoaște doar numele complete și aliasurile din paranteză. „Bordea” nu e alias pentru „Cătălin Bordea” → `named` e gol → refuz. Modelul știa cine e.
- Simptom 2: „Propune ceva pentru INNA și Selly, poate un vlog” → modelul scrie `projectType: video_series`, Query-ul final nu mai are tipul.
- Cauză 2: `normalizeCasting` (`interpretScope.ts:137-140`) șterge `projectType` la idei dacă textul nu conține unul din cuvintele dintr-o listă fixă (duet, song, series, show, podcast...). „vlog” nu e în listă.
- Simptom 3: „Un brand de bere vrea o campanie de vară cu doi artiști, pe cine propui?” → `AiError` (eroare AI pe ecran). Modelul scrie de două ori identic Segment Anchor + `groups`; regula 3 din `query-spec.md` interzice grupuri cu Anchor Segment; la temperatură 0 retry-ul repetă același răspuns.
- Dovadă: `out-a-cazuri2.txt` (cele trei întrebări; la 1, `refusedBy: checkScope`; la 3, două apeluri identice și `failed validation twice`).
- Simptom 3b: „Am un brand de cosmetice, vreau două influencerițe pentru o campanie pe Instagram” → aceeași `AiError` (Segment + grupuri). 2 din 2 brief-uri „brand necunoscut + doi oameni” cad.
- Cât de des: 4 din ~28 de întrebări noi de campanie/idee. Orice nume scurt („Bordea”, „Velea”, „Motans”) declanșează cauza 1 la idei și plasări.
- Direcția de reparare: verificările de după model să lucreze pe id-uri (ce a rezolvat modelul + lista de aliasuri din date), nu pe re-citirea textului cu regex. Când o regulă de Query (ex. regula 3) nu poate fi satisfăcută, serverul degradează explicit (scoate Anchor-ul de Segment și îl pune ca filtru de public, cu avertisment) în loc de retry identic + eroare.
- Ce cod se poate șterge: ramura de nume din `checkScope` (`:87-100`), lista de cuvinte din `normalizeCasting` (`:137-140`).
- Legătură: confirmă C1 și C2 (refuz/eroare la întrebări normale).

### A7. Retry-ul de validare la temperatură 0 nu repară, doar dublează timpul
- Simptom: din 81 de ture cu model (toate rulările mele), 16 au avut două apeluri (primul răspuns respins) și 6 s-au terminat cu `AiError` (eroare AI pe ecran). Mediana 5,4 s, p90 11,7 s, maxim 25,2 s. Retry-ul fie repetă același răspuns (temperatură 0), fie „repară” pierzând o cerință (A1, A10) sau schimbând tipul cererii (A15).
- Cauză: `modelClient.ts:217` face un singur retry cu mesajul de eroare; Interpret rulează la temperatură 0 (`modelClient.ts:16`). Mesajele de eroare sunt formulate pentru reguli interne („rule 3: resultType groups is allowed only with...”, „intent: facts require a factual subject without casting constraints”), iar pentru cererea omului nu există o formă validă. Primul răspuns respins e des un câmp inventat (`excludeGenreIds` în 6 din 6 ture cu „fără/nu trap”, `history.genreIds`), adică un nume pe care modelul îl așteaptă și schema nu îl are.
- Dovadă: `out-a-cazuri1.txt`, `out-a-cazuri2.txt`, `out-a-cazuri3.txt`, `out-a-stabil.txt` (câmpul `modelCalls` cu două intrări). Latențe măsurate cu alți agenți pe același Mac (pot include coadă).
- Cât de des: ~20% din ture au retry, ~7% se termină în eroare.
- Direcția de reparare: formele de cerere complete (A1, A3); câmpurile pe care modelul le inventează constant (`excludeGenreIds`) fie acceptate și traduse determinist în `not`, fie numite explicit în prompt; pentru conflicte de reguli cunoscute serverul degradează determinist (A6), nu prin retry. Butonul „Încearcă din nou” e inutil la temperatură 0.
- Ce cod se poate șterge: —
- Legătură: confirmă C1, nou pentru latență și pentru „AI-ul nu cade în timpul prezentării”.

### A8. Cererile lungi, cu două cerințe, cad sau pierd o jumătate
- Simptom: „Caut trei invitați pentru BigBro Podcast, unul să fie cântăreț și ceilalți comedianți, și să nu fi apărut împreună până acum” → `AiError` după 25 s (două apeluri de 11,6 și 13,6 s). „Spune-mi cu cine a lucrat Smiley și propune-mi pe cineva nou pentru o piesă cu el” → doar a doua jumătate (10 parteneri noi), lista colaboratorilor lipsește, fără nicio mențiune.
- Cauză: (1) primul răspuns al modelului era rezonabil (`positions`: cântăreț, comedian, comedian), dar `groupCountProblems` (`src/server/ai/interpretGroups.ts:205`, regex `implied` pe „unul să”) cere `groupConditions at_least 1`; la retry modelul scrie `exactly 1 / exactly 2`, iar regula cere tot `at_least 1` → eșec. Două formulări corecte ale aceleiași intenții sunt respinse de o regulă scrisă pentru o altă frază. (2) Un Query are o singură intenție (`facts` sau `rank`); nu există o formă pentru „răspunde la două lucruri”, iar modelul alege una tăcut.
- Simptom 3: după „Am nevoie de cineva pentru o campanie de vară” (grupuri), „doar unul singur, nu perechi” → `AiError`. Primul răspuns al modelului era corect (`refine`, `resultType: people`); a fost respins de `groupCountProblems` (regex-ul `quantifier` vede „doar unul” și cere o regulă de membru „exactly 1”), iar la retry modelul a scris `groupSize: 1` (invalid).
- Dovadă: `out-a-cazuri2.txt` (cele două întrebări), `out-a-cazuri3.txt` („doar unul singur”).
- Cât de des: frazele de brief reale (2 din 2 încercate) și orice continuare cu „unul / doi” în ea.
- Direcția de reparare: (1) verificarea numărului de membri să accepte orice reprezentare echivalentă (positions sau groupConditions) — sau să dispară, dacă modelul alege dintr-o formă de cerere cu câmpuri explicite pentru „membrii grupului”; (2) Interpret poate întoarce o listă scurtă de cereri (max. 2) sau semnalează `partial` cu partea pe care n-o acoperă, iar interfața o spune („Am răspuns la a doua parte. Întreabă separat: «Cu cine a lucrat Smiley?»”).
- Ce cod se poate șterge: `groupCountProblems` (`interpretGroups.ts:168-216`) dacă forma devine explicită.
- Legătură: confirmă C1, C2.

### A9. Cuvinte importante din brief dispar tăcut, iar unele devin filtre greșite
- Simptom: „Am nevoie de cineva pentru o campanie de vară” → doar `projectType: brand_campaign` („vară” dispare). „Brief: campanie de toamnă pentru o rețea de fast-food, public 18-24, buget mic. Cine?” → `budget: 0` (din „buget mic”), „toamnă” dispare. „Vrem o emisiune nouă de gătit” → „gătit” dispare. „vreau un featuring pt nicole cherry cu un rapper” → Skill `freestyle_rap` + `roles: featured` → 1 singur rezultat.
- Cauză: Query-ul nu are câmpuri pentru sezon, temă sau ton; promptul cere „write a field only when the question asks for it in words” și nu are un canal pentru „am înțeles, dar nu pot filtra după asta”. `unverified` există, dar pune căutarea pe pauză (nu rulează), deci modelul îl evită pentru cerințe neistorice.
- Dovadă: `out-a-cazuri2.txt`, `out-a-stabil.txt`.
- Cât de des: majoritatea brief-urilor de campanie conțin cel puțin un cuvânt fără câmp.
- Direcția de reparare: un câmp de ieșire `notApplied: string[]` (cuvintele exacte din întrebare care n-au intrat în filtre), afișat ca o linie scurtă; „buget mic” → nici un buget (nu 0). Pitch poate folosi aceste cuvinte ca brief creativ.
- Ce cod se poate șterge: —
- Legătură: confirmă C1 (cazul „vară” din predare), nou: `budget: 0`.

### A10. Răspunsuri factuale greșite, spuse cu încredere (retry-ul înlocuiește cerința)
- Simptom: „Cine dintre ai noștri n-a apărut niciodată într-un podcast?” → „51 de Talente” care **n-au apărut la BigBro Podcast** (nu „în niciun podcast”). „ce artisti avem pe rap?” → 1 Talent (Killa Fonic), după Skill-ul „freestyle rap”, în loc de genurile Hip-Hop/Trap. „ce au făcut împreună Delia și Smiley?” → colaboratorii Delia (A1).
- Cauză: primul răspuns la „podcast” folosea un câmp inexistent (`history.genreIds`); mesajul de retry nu spune cum se exprimă „orice podcast”, iar modelul a ales un podcast din listă. Query-ul de fapte nu are un filtru pe Genre/tip de format al proiectului în `history` (are `types`, `projectId`), deci „orice podcast” nu se poate scrie decât aproximativ. La „rap”, Genre și Skill concurează în prompt, iar nimic nu verifică alegerea.
- Dovadă: `out-a-cazuri2.txt` (cele două întrebări; la podcast, două apeluri: `genreIds` respins, apoi `projectId: prj_bigbro_podcast`).
- Cât de des: 3 din ~20 de întrebări factuale noi au dat un răspuns greșit fără avertisment. E cel mai grav tip de eșec pentru scopul „nu primește niciodată un răspuns greșit spus cu încredere”.
- Direcția de reparare: (1) interfața arată mereu, într-o linie, ce a înțeles („Talente din casă care n-au apărut la BigBro Podcast”) — omul vede imediat substituția; (2) la retry, o cerință nu poate fi înlocuită cu una mai îngustă: serverul compară entitățile numite în cele două răspunsuri și, dacă diferă, pune pauză cu explicație; (3) `history` primește genul proiectului dacă datele îl au (de verificat cu agentul D).
- Ce cod se poate șterge: —
- Legătură: confirmă C1, C2.

### A11. Perioadele și disponibilitatea se interpretează greșit
- Simptom: „Care artist e liber în august pentru un concert?” (azi 18 dec. 2026) → `periodStart 2026-08-01, periodEnd 2026-08-31`, o lună trecută; 10 Talente toate la egalitate pe primul loc.
- Cauză: promptul are tabelul de perioade, dar „august” fără an nu e mapat la următorul august. Nimic de după model nu verifică „perioadă viitoare pentru disponibilitate”.
- Dovadă: `out-a-cazuri2.txt`.
- Cât de des: orice lună numită fără an, după ce luna a trecut.
- Direcția de reparare: regulă în tabelul de perioade („o lună fără an = următoarea apariție”) și o verificare deterministă (perioadă trecută la `rank` → mutată cu un an, cu avertisment).
- Ce cod se poate șterge: —
- Legătură: nou (mic, dar vizibil în demo).

### A12. Ruta regex pentru fapte prinde formularea, nu întrebarea: aceeași intenție are trei soarte
- Simptom (33 de formulări ale acelorași 6 întrebări factuale, fără model): 13 primesc răspuns direct, 4 primesc **refuz** `clarify` („Nu pot identifica un singur proiect. Scrie titlul complet și numele artistului.”), 10 merg la model (unde perechile se pierd, A1), 6 sunt refuzuri `outsideScope`. Exemple de refuz: „Ce proiecte au Smiley și Connect-R împreună?” (predarea, §7.1, o dădea ca prinsă corect: e prinsă, dar refuzată), „Ce colaborări au Smiley și Connect-R?”, „Câte episoade de Testul Poligraf are Smiley?”, „În ce episoade din Testul Poligraf a apărut Smiley?”. La model ajung: „Ce au făcut împreună Smiley și Connect-R?”, „Smiley și Connect-R au lucrat împreună?”, „Proiectele comune ale lui Smiley și Connect-R”, „Piesele Deliei”, „Delia pe ce piese a cântat?”, „Delia și Antonia se cunosc?”.
- Cauză: `projectFactQuestion` (`interpretProjectFacts.ts:86-127`) taie prefixe și verbe dintr-o listă fixă, apoi cere ca restul să fie exact „Nume” sau „Nume și Nume” (`subjects`, `:39-46`). Un cuvânt rămas („au Smiley”, „din Testul Poligraf”) → refuz, nu trimitere la model. Regula refuză în loc să lase modelul să încerce.
- Dovadă: `npx tsx pregatire/explorare/tools/trace.ts --no-model --file pregatire/explorare/tools/a-reguli.json` → `out-a-reguli.txt`.
- Cât de des: 4 din 23 de formulări factuale nerefuzabile sunt refuzate de regex; 10 din 23 depind de model, care nu are forma (A1).
- Direcția de reparare: forma `projectFacts` scrisă de model (A1); până atunci, cel puțin: un eșec al regex-ului întoarce `undefined` (merge la model), nu `clarify`.
- Ce cod se poate șterge: `projectFactQuestion` după ce modelul scrie `projectFacts`.
- Legătură: confirmă C1 (punctul din predare §7.1 e mai grav decât s-a scris: o parte din formulări sunt refuzate, nu doar trimise la model).

### A13. Codul și modelul contrazic `ai.md` la numărul de persoane
- Simptom: „care 3 persoane s-ar potrivi pentru o serie nouă pe youtube de comedie” → `people, limit 3` de 3 ori din 3 (`ai.md:148-150`: „Three people who … with no Anchor is one group of 3”). „Am nevoie de cineva pentru o campanie de vară” → **grupuri de 2** de 3 ori din 3 (`ai.md:136-137`: „Interpret selects people for individual casting even if the model omits Result Type”).
- Cauză: (1) promptul are regula, dar condiționată: „In a group request a number of people with no Anchor is the size of one group” (`interpretPrompt.ts:66`); modelul nu citește „care 3 persoane s-ar potrivi” ca cerere de grup, iar `normalizeCasting` nu corectează; (2) `individualCasting` (`interpretConditions.ts:18-19`) recunoaște casting-ul individual doar prin `\b(?:cine|who|find|recomanda…)\b`; „cineva” nu se potrivește cu `\bcine\b`, deci rămâne default-ul manual (`groups`, 2).
- Dovadă: `out-a-stabil.txt` (răspunsul modelului e identic la fiecare rulare: `{"projectType":"brand_campaign","unknownNames":[]}`).
- Cât de des: determinist. Diferența „people la Alex / groups azi” nu vine din eșantionare (temperatura e 0 și ieșirea e identică byte cu byte), ci din prompt (data și listele se schimbă) + regula de mai sus. Un prompt diferit cu o zi poate schimba ruta.
- Direcția de reparare: forma de cerere să aibă `resultType` obligatoriu (fără default ascuns); regula „cineva/cine/3 persoane” scrisă în prompt cu exemple; ștergerea `individualCasting`.
- Ce cod se poate șterge: `individualCasting`.
- Legătură: confirmă C1 (și ipoteza din predare că „3 persoane” trebuia să fie echipă).

### A14. „Rezultatele sunt de la căutarea anterioară” și exemplul fix fac refuzul de neînțeles
- Simptom: la „Fă-mi un plan de campanie.” sau „cat costa inna” cu o căutare pe ecran, omul citește întâi „Rezultatele sunt de la căutarea anterioară.”, apoi „Nu pot răspunde la asta. Încearcă «Cine s-ar potrivi ca invitat la Testul Poligraf?»”.
- Cauză: `page.tsx:663-665` pune prefixul `warnings.outOfScopePrevious` ori de câte ori există `query` (cardurile vechi rămân pe ecran, conform `product.md`, „Done means no search is run, including when a previous search is on screen”). Prefixul explică de ce cardurile de dedesubt sunt vechi, dar e afișat **înaintea** motivului și pare răspunsul. `refusal()` nu poartă nici întrebarea înțeleasă, nici o alternativă: `ScopeReason` are 9 valori (`src/shared/api.ts:91`), iar textul și exemplul sunt fixe în `messages/*.json` („Only the Interface supplies the wording and example”, `ai.md:451`). Fără refuz din model nu există `reason` deloc.
- Dovadă: cod citat; reprodus pe „Cine e cel mai urmărit artist al nostru?”, „Pentru o campanie de telefonie, e mai bun Selly sau Micutzu?” (`out-a-cazuri2.txt`).
- Cât de des: orice refuz cu o căutare pe ecran.
- Direcția de reparare: refuzul poartă `reason` + `nearest` (o cerere validă, deja interpretată, pe care interfața o poate rula cu un buton: la „e mai bun Selly sau Micutzu?” → comparația celor doi; la „cât costă INNA” → „Onorariile nu sunt în date. Vezi colaborările INNA”). Prefixul devine o etichetă discretă pe cardurile vechi, nu prima frază. Mesajul `clarify` se desparte pe cauze (nume ambiguu: „Care Delia: Delia sau Delia Degan?”; persoană negăsită; formulare neînțeleasă).
- Ce cod se poate șterge: exemplele fixe din `warnings.*` (devin generate din `nearest`). Inventarul complet al refuzurilor: secțiunea „Refuzurile (C2)”.
- Legătură: confirmă C2.

### A15. Refuzul „featuring pentru MIRA” reprodus: un câmp inventat + retry + `checkScope`
- Simptom: cu „cu cine ar putea face inna o piesa? prefer pe cineva cu care nu a mai lucrat” pe ecran, „Un featuring pentru MIRA, dar nu trap.” → refuz `one_talent`: „Rezultatele sunt de la căutarea anterioară. Numește până la trei persoane pentru un proiect existent sau o idee nouă.” — exact mesajul văzut de Alex. Fără căutare pe ecran: nu e refuzată, dar retry-ul scoate „piesă” din Query și apar YouTuberi (Laura Giurcanu) printre 4 egali pe 84 (3 din 3 rulări identice). După ideea „Delia și The Motans” pe ecran: devine `ideas` (perechi MIRA + X), nu parteneri de featuring.
- Cauză (lanț determinist): (1) modelul scrie `excludeGenreIds` (nu există; `not genreIds` e forma corectă) → validare eșuată; (2) la retry, cu căutarea INNA pe ecran, modelul schimbă `mode: new` în `refine` și scrie `resultType: ideas`, `additionalTalentIds: [tal_inna]`; (3) `checkScope` (`interpretScope.ts:93`) vede că INNA nu e numită în întrebare → `one_talent`. Pagina adaugă prefixul (A14).
- Dovadă: `out-a-cazuri3.txt`, primele două conversații (`refusedBy: checkScope`); `out-a-stabil.txt` (fără context).
- Cât de des: determinist pentru acest context; orice „fără <gen>” declanșează pasul (1) (6 din 6 ture).
- Direcția de reparare: `excludeGenreIds` (și analoagele) acceptate ca prescurtare; o cerere nouă cu un alt Talent numit = `new`, verificat determinist (Anchor nou numit în text și absent din căutarea curentă → nu poate fi `refine` cu Talentele vechi).
- Ce cod se poate șterge: —
- Legătură: confirmă ipoteza din predare („modelul a citit-o ca idee, iar `checkScope` a refuzat”), cu cauza exactă.

### A16. Reviziile de Pitch scrise în chat devin filtre și golesc rezultatul
- Simptom: după ideea „Delia și The Motans”, în chat: „fă-o mai amuzantă” → filtru `communicationStyles: comic` pe perechea fixă → **0 rezultate** (ideea dispare). „și dacă e pe TikTok, 30 de secunde?” → constrângerile de Pitch sunt corecte (`ideaConstraints`), dar lista rămâne goală. „fără cântat” → `AiError`.
- Cauză: reviziile de Pitch au o casetă separată în detaliul cardului (`PitchRequests`, `src/components/PitchContent.tsx:44` → `revisePitch`, `page.tsx:230`); chat-ul trimite tot la Interpret, care nu are o operație „revizuiește ideea de pe ecran” și traduce tonul într-un filtru de Talent. `applyIdeaBrief` recunoaște doar vocabularul `mergeConstraints` (durată, platformă), nu „mai amuzantă” sau „fără cântat”.
- Dovadă: `out-a-cazuri3.txt`, conversația „Delia și The Motans”.
- Cât de des: orice cerere de revizie tastată în chat (cum ar face oricine într-o interfață conversațională).
- Direcția de reparare: o operație de ecran `revise_idea(text)` (A3) care merge la Pitch cu ideea curentă; o singură casetă de text.
- Ce cod se poate șterge: caseta separată de revizie, după unificare (decizie de frontend).
- Legătură: confirmă C1; legătură cu zona C (Pitch).

## Inventarul regulilor pe text

Metodă: citire integrală a `src/server/ai/interpret*.ts` (18 fișiere, 2.201 linii fără teste) și `src/components/followUp.ts` (95); PR-ul = primul commit cu numele funcției (`git log -S'<nume>' --reverse -- src`), urcat la merge-ul PR-ului. „Test” = fișierul care o exercită; **F** = testul fixează o formulare (cere `model.sent` gol pe o frază exactă sau un răspuns greșit anume al modelului), **I** = testul verifică o regulă de Query, indiferent de formulare. „Șters?” = dacă poate dispărea când modelul are formele de cerere complete și ecranul (variantele a/b de mai jos).

### Stratul 1: client (`src/components/followUp.ts`, PR #79)

| Regulă | Ce prinde | Test | Șters? |
|---|---|---|---|
| `compare` | „compară X cu Y / compare A and B” cu ordinale sau numere | `components/conversation.test.ts`, F | da, dacă Interpret primește ecranul; rămâne butonul |
| `choose` (`indexOf`) | „al doilea”, „aleg a doua variantă”, „the second one” | idem, F | da (idem) |
| `combined` | „<ordinal> păstrează/schimbă …” | idem, F | da |
| `idea` | „fă-mi o idee cu ei / cei doi / grupul acesta” (listă fixă de pronume) | idem, F | da |
| `replacement` | „păstrează X și schimbă Y [fără <skill>]”; **orice** text care începe cu păstrează/schimbă/înlocuiește și nu se potrivește exact → `clarify` (A5) | idem, F | da; operația rămâne în `conversation-state.ts` (`replaceMember`, `selectedQuery`, cod bun) |

### Stratul 2: server, înainte de model (ordinea din `interpretCasting`, `interpret.ts:274-307`)

| # | Regulă (fișier) | Ce prinde | De ce există | Test | Șters? |
|---|---|---|---|---|---|
| 1 | `splitPreference` (`interpretPreference.ts`, PR #68) | „prefer colaborări noi / proven chemistry / modul descoperire” ca preferință separată | modelul nu poate scrie `connectionPreference` (`interpret.ts:35` îl omite) | `interpretFollowUp.test.ts`, F | da, dacă modelul scrie câmpul |
| 2 | `talentMentions().ambiguous` (`interpretNames.ts`, PR #72) | un nume care se potrivește cu 2+ Talente → `clarify` | aliasuri ambigue | `interpretPairs.test.ts`, I | nu (logică de date); mesajul e greșit (C2) |
| 3 | `newExperienceQuestion` (`interpretConditions.ts:153`, PR #76) | „acum cine are experiență în/cu …” după o listă de fapte → uită căutarea curentă | modelul păstra colaboratorul vechi | `interpretHistory.test.ts`, F | da |
| 4 | `excludeFromSearch` (`interpretExclusions.ts`, PR #72) | „fără X și Y / excluding X / fără externi” ca continuare | modelul pierdea filtre la excludere | `interpretFollowUp.test.ts`, F | da (modelul a făcut corect „altcineva în locul lui Smiley”) |
| 5 | `pairQuestion` (`interpretPairs.ts`, 184 linii, PR #49→#70) | ~10 șabloane: „doar artiste”, „fără podcast împreună”, „cine a produs muzică pentru X”, „cu ce artistă ar putea X să scoată prima piesă”, „o artistă cu care X nu a lansat nicio piesă”, „duo/trio care au cântat împreună dar nu podcast”, „doi artiști …”, „o colaborare muzicală nouă”, „arată-mi artistele” | modelul nu poate scrie `pairHistory`; gen (`gender`) interzis modelului; întrebări dintr-o verificare manuală | `interpretPairs.test.ts` (13 teste), F | da, dacă modelul scrie `pairHistory`; filtrul de gen rămâne o decizie explicită (vezi Întrebări) |
| 6 | `projectFactQuestion` (`interpretProjectFacts.ts`, 128, PR #69) | „ce proiecte au (făcut împreună) A și B”, „pe ce piese apare X”, „de câte ori a fost X la Y”, „ce legătură e între A și B”, „episoadele din Y în care a apărut X” | modelul nu poate scrie `projectFacts` (`interpret.ts:35`) | `interpretProjectFacts.test.ts` (12), F | da, dacă modelul scrie `projectFacts` (A1) |
| 7 | gardă `projectFacts` (`interpret.ts:297-300`) | „doar/numai/fără …” după o listă de proiecte → `clarify` | rafinări nesuportate | `interpretProjectFacts.test.ts`, F | da |
| 8 | `outsideScope` + `pastProjects` (`interpretScope.ts:41-61`, PR #41) | preț („cât costă”), plan de campanie, „cel mai popular”, salut; „ce proiecte a făcut X” (→ `past_projects`); „vreau un proiect cu X” (→ `one_talent`) | refuz rapid fără model, cerut de `product.md` | `interpretScope.test.ts`, F | parțial: prețul și planul pot rămâne ca scurtătură; `pastProjects` refuză ce n-a prins ruta 6 și dispare odată cu ea |
| 9 | `namedPlacement` (`interpretScope.ts:18-39`, PR #45) | „în ce proiecte s-ar potrivi A și B (împreună)” | scurtătură fără model | `interpretProjects.test.ts`, F | da (modelul scrie `projects` + `additionalTalentIds`) |
| 10 | `episodeQuestion` (+ `numberedEpisode`, `compilationQuestion`, `sharedEpisode`, `twoShows`; `interpretEpisodes.ts` + `interpretSeries.ts`, PR #52) | „cine a fost invitat în episodul 12 din X”, „Best Of din X”, „cine a fost la X și la Y”, „cu cine a fost X în același episod din Y” | episoadele numerotate și compilațiile nu se pot cere sigur prin model | `interpretEpisodes.test.ts` (11), `interpretSeries.test.ts` (5), F | parțial: rezolvarea titlu+număr → id e logică de date (păstrată ca funcție), șabloanele de frază se pot șterge |
| 11 | `unsupportedRequest` (+ `crew`, `pairComparison`, `videoProduction`; `interpretSafeguards.ts:11-76`, PR #50/#52) | „păstrează/schimbă primul…” (→ `selection`), „cine a scris piesa” (→ `missing_credits`), „s-au confruntat / au fost în același episod” (→ `pair_history`), „cine a produs videoclipul”, „invitatul cui”, „e liber pentru alt brand / încape în buget” (→ `feasibility`), „cine a regizat X și cine a produs piesa” | întrebări dintr-o verificare manuală la care datele nu au răspuns | `interpretSafeguards.test.ts`, `interpretCreditGuards.test.ts`, F | da ca regex; motivele (lipsă credite de compoziție, de producție video) devin `reason` ale unui refuz scris de model |
| 12 | `missingNibiruCampaign` + `standaloneCampaign` (`interpretEvidence.ts:230-248`, `interpret.ts:220,304-307`, PR #39) | „cine (nu) a făcut o campanie pentru NIBIRU” | NIBIRU are programe, nu campanii; caz de demo | `interpretConditions.test.ts`, `interpretGroups.test.ts`, F | da (cazul general e acoperit de `separateHistory.campaign`) |

### Stratul 3: server, după model (`interpretedSchema`, `interpret.ts:120-260`, apoi `interpret.ts:316-319`)

| Regulă | Ce face | PR | Test | Tip | Șters? |
|---|---|---|---|---|---|
| gardă `gender` (`:135`) | modelul nu poate pune filtru de gen | #70 | `interpretPairs.test.ts`, I | logică | nu |
| `subset` (`:140-144`, `:190-196`, `:236`) | „doar dintre ei / din lista asta” cere `refine`; `narrowHistory`, `widensSubset` | #49 | `interpretHistory.test.ts`, F+I | regex + logică | regex-ul da; `widensSubset` nu |
| `ideas/projects` fără Talent Anchor → `outOfScope` (`:146`) | refuz generic | #45 | `interpretProjects.test.ts`, I | logică | nu, dar cu `reason` (C2) |
| `excludeTalentTypes` (`:149-156`) | repară o prescurtare greșită a modelului („fără producători”) | #49 | `interpretCredits.test.ts`, F | reparare | da |
| `individualCasting` (`interpretConditions.ts:11`) | casting fără Anchor → `people` dacă nu se cer grupuri | #39 | `interpret.test.ts`, I | regex | parțial; e regula din `ai.md` |
| `skillQuestion` (`:141`) | „cine se pricepe la X” → `facts` | #76 | `interpretHistory.test.ts`, F | regex | da |
| `normalizeCasting` (`interpretScope.ts:135`) | șterge `projectType` inventat la idei (listă de cuvinte, A6); condiție simplă → filtru listă; `limit == groupSize` | #41 | `fixedIdeas.test.ts`, `interpret.test.ts`, F | regex + normalizare | lista de cuvinte da; normalizarea nu |
| `historicalCredits` / `musicCredits` / `performancePartner` (`interpretCredits.ts`) | completează rolurile vocale „lead, featured” pe credite muzicale; credit „featured” | #49/#52 | `interpretCredits.test.ts`, F | regex | da, dacă promptul cere rolurile explicit |
| `programmeRoster` (`interpretConditions.ts:126`) | „cine apare în programele NIBIRU” → descendenți + externi | #76 | `interpretConditions.test.ts`, `interpretHistory.test.ts`, F | demo NIBIRU | da |
| `episodeGuestRole` (`interpretEpisodes.ts:162`) | „ce invitați au apărut în episoadele…” → rol guest | #52 | `interpretEpisodes.test.ts`, F | regex | da |
| `filmCriteria` / `filmProblem` (`interpretFilm.ts`) | „a jucat în filme” → credite de distribuție; „experiență de actorie” → Skill sau credit | #77 | `interpretFilm.test.ts`, F | regex | da (regulă în prompt + schema) |
| `countedStatus` (`interpretGroups.ts:122`) | „extern” în condiții pe membri → câmpul `external` | #54 | `interpretGroups.test.ts`, F | regex | da |
| `separateHistory` / `requiredNames` / `unknownNameProblems` / `unknownStartProblems` | nume necunoscute, istoric neverificabil → `unverified` | #10/#35/#39 | `interpretChecks.test.ts`, I | logică | nu (bune) |
| `projectParticipation` (`interpretScope.ts:105`) | „împreună / același episod / separat”, „doi/trei invitați” → `simultaneous`, `groups` | #52 | `interpretProjects.test.ts`, `interpretPositions.test.ts`, F | regex | da, dacă forma are „câți / împreună” explicit |
| `applyIdeaBrief` (`interpretIdeas.ts`) | constrângeri creative pentru Pitch, `nonMusic`, „duet” → song | #52 | `fixedIdeas.test.ts`, I | logică + regex | parțial |
| `constraintProblems` (`interpretSafeguards.ts:128`) | 11 verificări: trio fix, film, contradicție, „cu cine a cântat” = facts, „nu a colaborat cu”, „cel puțin N credite”, „după 2020”, brand/proiect numit, Anchor numit, excluderi | #50 | `interpretSafeguards.test.ts`, `interpretHistory.test.ts`, F | regex (contradicția e I) | `contradiction` nu; restul da |
| `historyProblems` (`interpretCredits.ts:72`) | partener de cântat; „reality de aventură” = Skill | #52 | `interpretCredits.test.ts`, F | regex, un caz de audit | da |
| `historyIdentityProblems` (`interpretScope.ts:157`) | id-urile din `withTalentId` trebuie să fie numite în întrebare | #49 | `interpretHistory.test.ts`, I | logică pe nume | păstrat, pe id-uri |
| `groupCountProblems` (`interpretGroups.ts:168`) | „unul să…”, „cel puțin doi…”, „unul X și celălalt Y” → `groupConditions` / `positions` | #54 | `interpretGroups.test.ts`, `interpretPositions.test.ts`, F | regex | da (A8 o arată stricând un răspuns corect) |
| `sameEpisodeLimit` (`interpretSafeguards.ts:78`) | „doi/trei invitați în același episod” peste locurile din Open Roles → `capacity` | #50 | `interpretSafeguards.test.ts`, F | regex + date | regex da; verificarea pe locuri se poate face din Query (`simultaneous`) |
| `checkScope` (`interpretScope.ts:64`) | plasare/idee cerută dar `resultType` altul; nume din brief care nu sunt în grup → `one_talent` | #41 | `interpretScope.test.ts`, `fixedIdeas.test.ts`, F | regex | da ca regex; verificarea „Talentele fixe = numele din întrebare” rămâne, pe id-uri (A6) |
| `ideas` + `unknownNames` → `one_talent` (`interpret.ts:317`) | idee cu un nume necunoscut | #52 | `fixedIdeas.test.ts`, I | logică | nu |

### Numărătoarea (aproximativă, pe linii de cod fără teste)

| Categorie | Linii | Unde |
|---|---|---|
| Regex pe formulări (rute și reparații) | ~1.150 server + 95 client ≈ **1.245** | `interpretPairs`, `interpretProjectFacts`, `interpretEpisodes`, `interpretSeries`, `interpretSafeguards` (fără `contradiction`), `interpretScope` (fără `refusal`), `interpretGroups`, `interpretFilm`, `interpretCredits`, `interpretPreference`, `interpretExclusions`, părți din `interpretConditions` și `interpret.ts`, `followUp.ts` |
| din care scrise pe întrebări-exemplu din audit / demo (NIBIRU, Testul Poligraf „s-au confruntat”, „reality de aventură”, „cine a regizat X și cine a produs piesa”) | ~300 | `missingNibiruCampaign`, `standaloneCampaign`, `programmeRoster`, `crew`, `pairComparison`, `videoProduction`, `firstSong`, `historyProblems` (reality), cea mai mare parte din `pairQuestion` |
| Logică de Query legitimă (schema, rafinare, nume, id-uri, istoric neverificabil, contradicții, cache) | ~570 | `interpret.ts` (fără regex), `interpretNames`, `interpretEvidence` (fără NIBIRU), `separateHistory`/`widensSubset`/`omit`, `contradiction`, `historyIdentityProblems`, `interpretCache` |
| Prompt | 175 | `interpretPrompt.ts` |
| Teste care fixează formulări | estimat ~2/3 din cele 207 blocuri `it`/`it.each` din `src/server/ai/interpret*.test.ts` + `fixedIdeas.test.ts` (estimare după citirea a 4 fișiere, nu numărare) | 10 fișiere Interpret verifică `model.sent` gol pe fraze exacte (rută regex); cele cu `fakeModel({...})` dau modelului un răspuns greșit anume și verifică reparația |

Concluzie: ~55% din codul Interpret există ca să recunoască sau să repare formulări; ~25% e logică de Query care trebuie păstrată. Testele aproape toate apără fraze, nu intenții: dacă ștergi o regulă, pică testul chiar dacă modelul ar răspunde corect.

## Refuzurile (C2): de unde vin și ce vede omul

Toate refuzurile de server sunt `refusal(question, reason?)` (`src/server/ai/interpretScope.ts:10`): `warnings: [{ code: "out_of_scope", params: { reason } }]` și un Query pus pe pauză cu întrebarea în `unverified`. Pagina nu rulează Query-ul (`src/app/app/page.tsx:456-458`) și afișează (`page.tsx:663-665`): prefixul `warnings.outOfScopePrevious` **dacă există un Query pe ecran** + `warnings.<reason>` sau `warnings.out_of_scope`.

| `reason` | Mesaj RO (`messages/ro.json`) | Cine îl produce | Potrivit? |
|---|---|---|---|
| (fără) | „Nu pot răspunde la asta. Încearcă «Cine s-ar potrivi ca invitat la Testul Poligraf?»” | `outsideScope` (preț, plan, popularitate, salut, „ce poți să faci?”); modelul scrie `outOfScope` (A3: „de ce sunt ăștia trei împreună?”, „e mai bun Selly sau Micutzu?”, „cât de cunoscută e Antonia pe TikTok?”); răspuns gol al modelului; `ideas`/`projects` fără Talent Anchor (`interpret.ts:146`); preferință singură fără căutare clasată (`interpret.ts:276`) | Nu: același exemplu fix pentru orice; nu spune de ce; pentru „ce poți să faci?” ar trebui să arate ce poate |
| `past_projects` | „Precizează talentul și tipul de proiect. Încearcă «Pe ce piese apare Delia?»” | `pastProjects` (`interpretScope.ts:42`) | Parțial: apare doar când regex-ul de fapte n-a prins |
| `one_talent` | „Numește până la trei persoane pentru un proiect existent sau o idee nouă. De exemplu, «Propune-mi o piesă cu Delia și INNA.»” | `namedPlacement` (nume necunoscut / >3), „vreau un proiect cu X”, `checkScope` (7 ramuri), idee cu nume necunoscut (`interpret.ts:317`) | Nu când numele a fost scris (A6: „Bordea”) sau când cererea era alt tip (MIRA, vezi A15) |
| `clarify` | „Nu pot identifica un singur proiect. Scrie titlul complet și numele artistului.” | nume ambiguu (`interpret.ts:289`), `projectFactQuestion` (8 ramuri), gardă `projectFacts` (`interpret.ts:298`), `pairQuestion` (~8 ramuri), `excludeFromSearch` (nume negăsit), `episodeQuestion`/`twoShows` (4), `crew` | Nu în majoritatea cazurilor: textul vorbește de „proiect” și când problema e un nume ambiguu, o persoană negăsită sau o coadă de frază („și ce rol a avut fiecare”) |
| `missing_episode` | „Nu am un episod documentat...” | `sharedEpisode`, `twoShows` | Da |
| `missing_credits` | „Creditele disponibile nu confirmă toate rolurile cerute. Pentru un videoclip pot verifica regia, dar nu și producția video.” | `crew`, „cine a scris piesa” (`interpretSafeguards.ts:63-66`), `videoProduction` | Parțial: a doua frază e despre video și apare și la „cine a scris piesa” |
| `selection` | „Selectează întâi un grup, apoi alege ce membru vrei să schimbi.” | `unsupportedRequest` (`interpretSafeguards.ts:60`) | Da, dar e o reparație a lui A3 |
| `pair_history` | „Nu pot confirma relația dintre cele două persoane. O compilație nu dovedește că s-au confruntat. Încearcă «Cu cine a colaborat Smiley?»” | `pairComparison`, „invitatul cui” | Parțial: exemplu fix cu Smiley, scris pentru o întrebare din audit |
| `feasibility` | „Tarifele, disponibilitatea și exclusivitățile din demo nu confirmă o rezervare...” | `unsupportedRequest` | Da (dar va trebui rescris când valorile demo dispar) |
| `capacity` | „Proiectul are mai puține locuri de invitat...” | `sameEpisodeLimit` | Da |

Refuzuri din client (nu ajung la server), `src/components/useConversation.ts:230`: `chat.clarify` („Selectează o variantă din listă, apoi alege ce vrei să schimbi.”) pentru orice `clarify` din `followUp.ts` (A5); `chat.unchanged` („Filtrele au rămas la fel...”) când modelul întoarce același Query (A3, „se potrivesc împreună?”); `chat.locked`. Erori: `errors.ai_invalid_output` („Modelul AI a dat un răspuns care nu poate fi folosit. Încearcă din nou sau folosește filtrele.”) — „încearcă din nou” nu ajută: la temperatură 0 modelul repetă același răspuns (A6, A8).

## Turele rulate (78 de ture noi + 12 de stabilitate)

Neon v8, 18 dec. 2026, promptul Interpret cald (`--prepare` → `ready`). Formulate ca de un om de la Global (A&R, campanii, invitați, featuring-uri), română cu și fără diacritice, greșeli de tastare, engleză, fraze lungi, continuări. Fișiere: `tools/a-cazuri1.json`, `a-cazuri2.json`, `a-cazuri3.json`, ieșiri `tools/out-a-cazuri*.txt`; tabelul se regenerează cu `python -I pregatire/explorare/tools/a-tabel.py` (verdictele sunt ale mele). Rută: `client:` = `followUp.ts`; numele unei funcții = regulă de server; `model×N` = N apeluri la model (2 = retry). Scriptul nu simulează cardul selectat (`selected = null`); pentru asta vezi A5 (`a-followup.ts`).

**Rezultat: 29 corecte (37%), 17 parțial corecte, 31 greșite sau refuzate fără motiv, 1 neverificat.** Greșelile se grupează pe 5 cauze: formă lipsă în ce poate scrie modelul (A1, A2, A3, A16), reguli care strică răspunsuri corecte (A5, A6, A8, A12, A13), cerințe pierdute tăcut (A4, A9), retry care schimbă cererea (A7, A10, A15), refuzuri fără motiv (A14).

**Stabilitate** (`tools/a-stabil.json` → `out-a-stabil.txt`, câte 3 rulări identice): „Am nevoie de cineva pentru o campanie de vară”, „Un featuring pentru MIRA, dar nu trap.”, „care 3 persoane…”, „cu cine a lucrat Alex Velea anul ăsta?” → ieșirea modelului e identică byte cu byte la fiecare rulare (temperatură 0), inclusiv retry-ul. Diferențele față de rulările lui Alex vin din context (căutarea de pe ecran, A15) și din prompt (data și listele), nu din eșantionare. Consecință pentru demo: un scenariu care merge azi merge identic până se schimbă data sau datele; după orice lot nou, scenariile trebuie re-rulate.

| # | Fișier/conv | Întrebare | Rută | Query (câmpuri nedefault) | Rezultat | ms | Corect? |
|---|---|---|---|---|---|---|---|
| 1 | cazuri1/1 | ce au făcut împreună Delia și Smiley? | model×2 | `{intent: facts, condition: {history: {types: [song, music_video, episode, film, live_show, festival, brand_cam…` | fapte: 11 Talente | 14734 | ✗ A1 |
| 2 | cazuri1/2 | ce au facut impreuna INNA si Alex Velea | model×2 | `—` | AiError | 14138 | ✗ A1 |
| 3 | cazuri1/3 | cu cine a lucrat Alex Velea anul ăsta? | model×1 | `{intent: facts, condition: {history: {withTalentId: tal_alex_velea, from: 2026-01-01, to: 2026-12-31}}, result…` | fapte: 29 Talente | 7031 | ✓ |
| 4 | cazuri1/4 | Ce colaborări are The Motans cu alți artiști din casă? | projectFactQuestion | `{unverified: [Ce colaborări are The Motans cu alți artiști din casă?]}` | refuz clarify | 27 | ✗ A12 |
| 5 | cazuri1/5 | Smiley și Alex Velea au cântat vreodată împreună? | model×2 | `{intent: facts, condition: {history: {types: [song, music_video], roles: [lead, featured], withTalentId: tal_a…` | fapte: 7 Talente | 15593 | ~ A2 |
| 6 | cazuri1/6 | What did Antonia and Alex Velea do together? | model×1 | `{intent: facts, condition: {history: {types: [song, music_video, episode, film, live_show, brand_campaign], wi…` | fapte: 35 Talente | 4204 | ✗ A1 |
| 7 | cazuri1/7 | Arată-mi tot ce a făcut Carla's Dreams în 2025 | model×1 | `{intent: facts, condition: {history: {withTalentId: tal_carlas_dreams, from: 2025-01-01, to: 2025-12-31}}, res…` | fapte: 0 Talente | 7091 | ~ 0 e corect în date, dar întreabă colaboratorii, nu creditele lui |
| 8 | cazuri1/8 | cine a produs piesele lui Irina Rimes? | model×1 | `{intent: facts, condition: {history: {types: [song, music_video], roles: [producer], withTalentId: tal_irina_r…` | fapte: 2 Talente | 6616 | ✓ |
| 9 | cazuri1/9 | Cine a fost invitat la BigBro Podcast? | model×1 | `{intent: facts, condition: {history: {projectId: prj_bigbro_podcast, scope: descendants, roles: [guest]}}, res…` | fapte: 3 Talente | 6013 | ✓ |
| 10 | cazuri1/10 | în ce episoade din Testul Poligraf a apărut Smiley? | projectFactQuestion | `{unverified: [în ce episoade din Testul Poligraf a apărut Smiley?]}` | refuz clarify | 4 | ✗ A12 |
| 11 | cazuri1/11 | cu cine a cântat Nicole Cherry? | model×1 | `{intent: facts, condition: {history: {types: [song, music_video], roles: [lead, featured], withTalentId: tal_n…` | fapte: 2 Talente | 7351 | ✓ |
| 12 | cazuri1/11 | doar cei din casă | model×1 | `{intent: facts, condition: {history: {types: [song, music_video], roles: [lead, featured], withTalentId: tal_n…` | fapte: 2 Talente | 1968 | ✓ |
| 13 | cazuri1/12 | Ce legătură e între Delia și Antonia? | projectFactQuestion | `{resultType: projects, goal: balanced, intent: facts, projectFacts: {talentId: tal_delia, withTalentId: tal_an…` | proiecte: 0 credite | 4 | ? legătură indirectă, de verificat |
| 14 | cazuri1/13 | cu cine a colaboart INNA in ultmii doi ani | model×1 | `{intent: facts, condition: {history: {withTalentId: tal_inna, from: 2024-12-18}}, resultType: people}` | fapte: 28 Talente | 5113 | ✓ |
| 15 | cazuri1/14 | Pe cine am putea invita la BigBro Podcast luna viitoare? | model×1 | `{ project,  prj_bigbro_podcast, periodStart: 2027-01-01, periodEnd: 2027-01-31, roles: [guest]}` | people 10, top Cătălin Bordea 80, 1 egali sus | 6811 | ✓ |
| 16 | cazuri1/14 | păstrează-l pe al doilea și găsește-i doi parteneri | client:clarify | `—` | — |  | ✗ A3/A5 |
| 17 | cazuri1/14 | de ce sunt ăștia trei împreună? | model×1 | `{unverified: [de ce sunt ăștia trei împreună?]}` | refuz generic (model outOfScope / schema transform) | 1630 | ✗ A3 |
| 18 | cazuri1/15 | Caut 3 invitați pentru A fost o Glumă, să fie amuzanți și să nu fi mai fost acolo | model×1 | `{condition: {and: [{field: genreIds, value: gen_comedy}, {history: {projectId: prj_a_fost_o_gluma, max: 0}}]},…` | groups 3, top Dan Badea + George Tănase + Ionuț Rusu 69, 1 egali sus | 10428 | ~ grup de 3; putea fi 3 variante |
| 19 | cazuri1/15 | înlocuiește-l doar pe cel extern | client:clarify | `—` | — |  | ✗ A3/A5 |
| 20 | cazuri1/15 | doar cei din casă | model×1 | `{condition: {and: [{field: genreIds, value: gen_comedy}, {history: {projectId: prj_a_fost_o_gluma, max: 0}}]},…` | groups 3, top Dan Badea + George Tănase + Ionuț Rusu 69, 1 egali sus | 2559 | ✓ |
| 21 | cazuri1/16 | Vrem o emisiune nouă de gătit pe YouTube, cine ar putea s-o prezinte? | model×1 | `{resultType: people, roles: [host], platforms: [youtube], projectType: video_series}` | people 10, top Selly 59, 8 egali sus | 4963 | ~ „gătit” pierdut, 8 egali |
| 22 | cazuri1/16 | și dacă e pe TikTok? | model×1 | `{resultType: people, roles: [host], platforms: [youtube, tiktok], projectType: video_series}` | people 10, top Selly 59, 8 egali sus | 2110 | ✗ A4 |
| 23 | cazuri1/17 | Cine ar fi un invitat bun la Testul Poligraf care n-a mai fost? | model×1 | `{condition: {history: {projectId: prj_testul_poligraf, max: 0}},  project,  prj_testul_poligraf, roles: [guest…` | people 10, top iRaffael (iRaphahell) (ext) 77, 1 egali sus | 6940 | ✓ |
| 24 | cazuri1/17 | altcineva în locul lui Smiley | model×1 | `{condition: {history: {projectId: prj_testul_poligraf, max: 0}},  project,  prj_testul_poligraf, roles: [guest…` | people 10, top iRaffael (iRaphahell) (ext) 77, 1 egali sus | 2552 | ~ Smiley nu era în listă, nimic spus |
| 25 | cazuri1/18 | Avem nevoie de doi comedianți pentru un podcast nou, care să se cunoască deja | model×1 | `{collaboration: worked_before, roles: [comedian], projectType: video_series}` | groups 10, top Dan Badea + Ionuț Rusu 78, 2 egali sus | 5034 | ✓ |
| 26 | cazuri1/18 | se potrivesc împreună? | model×2 | `{collaboration: worked_before, roles: [comedian], projectType: video_series}` | groups 10, top Dan Badea + Ionuț Rusu 78, 2 egali sus | 5736 | ✗ A3 |
| 27 | cazuri1/19 | care 3 persoane s-ar potrivi pentru o serie nouă pe youtube de comedie | model×1 | `{resultType: people, genreIds: [gen_comedy], platforms: [youtube], projectType: video_series, limit: 3}` | people 3, top BRomania 59, 3 egali sus | 5679 | ✗ A13 |
| 28 | cazuri1/19 | păstrează-l pe al doilea și găsește-i doi parteneri | client:clarify | `—` | — |  | ✗ A3 |
| 29 | cazuri1/19 | înlocuiește-l doar pe cel extern | client:clarify | `—` | — |  | ✗ A3 |
| 30 | cazuri1/19 | de ce sunt ăștia trei împreună? | model×1 | `{unverified: [de ce sunt ăștia trei împreună?]}` | refuz generic (model outOfScope / schema transform) | 1538 | ✗ A3 |
| 31 | cazuri1/20 | Who should we book as guests for BigBro Podcast? | model×1 | `{ project,  prj_bigbro_podcast, roles: [guest]}` | people 10, top Cătălin Bordea 80, 1 egali sus | 4098 | ✓ |
| 32 | cazuri1/20 | only in-house ones | model×1 | `{ project,  prj_bigbro_podcast, includeExternal: false, roles: [guest]}` | people 10, top Cătălin Bordea 80, 1 egali sus | 2041 | ✓ |
| 33 | cazuri1/20 | someone else instead of the first one | model×1 | `{ project,  prj_bigbro_podcast, includeExternal: false, roles: [guest], limit: 1}` | people 1, top Cătălin Bordea 80, 1 egali sus | 1809 | ✗ A3: limit 1 |
| 34 | cazuri2/1 | Cu cine ar putea face Alex Velea un featuring? | model×1 | `{ talent,  tal_alex_velea}` | people 10, top rareș 84, 3 egali sus | 2576 | ✓ |
| 35 | cazuri2/1 | fără trap | model×2 | `{condition: {not: {field: genreIds, value: gen_trap}},  talent,  tal_alex_velea}` | people 10, top rareș 84, 3 egali sus | 4556 | ✓ |
| 36 | cazuri2/1 | doar artiste | pairQuestion | `{ talent,  tal_alex_velea, condition: {and: [{not: {field: genreIds, value: gen_trap}}, {field: gender, value:…` | people 10, top Eva Timush 84, 1 egali sus | 3 | ✓ |
| 37 | cazuri2/2 | Un featuring pentru Antonia cu cineva din afara casei | model×1 | `{ talent,  tal_antonia, divisionIds: [div_externi], projectType: song}` | people 10, top Connect-R (ext) 70, 1 egali sus | 5524 | ~ actor în lista de featuring |
| 38 | cazuri2/3 | Ce producător ar merge pentru următoarea piesă a lui Irina Rimes? | model×1 | `{ talent,  tal_irina_rimes, talentTypes: [producer], projectType: song}` | people 6, top David Ciente 73, 1 egali sus | 5854 | ✓ |
| 39 | cazuri2/4 | vreau un featuring pt nicole cherry cu un rapper | model×1 | `{ talent,  tal_nicole_cherry, skillIds: [skl_freestyle_rap], roles: [featured], projectType: song}` | people 1, top Killa Fonic 55, 1 egali sus | 6854 | ~ „rapper” → Skill, 1 rezultat |
| 40 | cazuri2/5 | Who could feature on INNA's next single? | model×1 | `{ talent,  tal_inna, roles: [featured], projectType: song}` | people 10, top Alex Velea 80, 1 egali sus | 4958 | ✓ |
| 41 | cazuri2/6 | MIRA ar merge pe o piesă cu Carla's Dreams? | model×1 | `{ talent,  tal_mira, additionalTalentIds: [tal_carlas_dreams], resultType: ideas, projectType: song}` | ideas 1, top Carla's Dreams + MIRA (ext) 55, 1 egali sus | 5648 | ~ evaluare citită ca idee |
| 42 | cazuri2/7 | Un brand de bere vrea o campanie de vară cu doi artiști, pe cine propui? | model×2 | `—` | AiError | 14469 | ✗ A6 |
| 43 | cazuri2/8 | Avem o campanie pentru o bancă pentru tineri, căutăm un influencer de TikTok | model×1 | `{ segment,  seg_teens_tiktok_gaming, platforms: [tiktok], projectType: brand_campaign}` | people 10, top xSlayder (ext) 61, 2 egali sus | 5308 | ✓ |
| 44 | cazuri2/8 | doar din casă | model×1 | `{ segment,  seg_teens_tiktok_gaming, includeExternal: false, platforms: [tiktok], projectType: brand_campaign}` | people 6, top Selly 53, 1 egali sus | 2383 | ✓ |
| 45 | cazuri2/8 | și dacă e pe Instagram? | model×1 | `{ segment,  seg_teens_tiktok_gaming, includeExternal: false, platforms: [tiktok, instagram], projectType: bran…` | people 7, top Selly 53, 1 egali sus | 1835 | ~ A4: adaugă în loc să înlocuiască |
| 46 | cazuri2/9 | Cine dintre artiștii noștri a mai făcut campanii cu branduri? | model×1 | `{intent: facts, condition: {history: {types: [brand_campaign], min: 1}}, resultType: people, includeExternal: …` | fapte: 9 Talente | 5538 | ✓ |
| 47 | cazuri2/10 | Pentru o campanie de telefonie, e mai bun Selly sau Micutzu? | model×1 | `{unverified: [Pentru o campanie de telefonie, e mai bun Selly sau Micutzu?]}` | refuz generic (model outOfScope / schema transform) | 1599 | ✗ A14 |
| 48 | cazuri2/11 | Brief: campanie de toamnă pentru o rețea de fast-food, public 18-24, buget mic. Cine? | model×1 | `{ segment,  seg_young_adults_urban_lifestyle, budget: 0}` | people 10, top Irina Deaconescu 55, 2 egali sus | 6729 | ~ A9: buget 0, „toamnă” pierdut |
| 49 | cazuri2/12 | Dă-mi o idee de proiect pentru Delia și Puya | model×1 | `{ talent,  tal_delia, additionalTalentIds: [tal_puya], resultType: ideas}` | ideas 1, top Delia (ext) + Puya 60, 1 egali sus | 5315 | ✓ |
| 50 | cazuri2/13 | Propune ceva pentru INNA și Selly, poate un vlog | model×1 | `{ talent,  tal_inna, additionalTalentIds: [tal_selly], resultType: ideas}` | ideas 1, top INNA + Selly 60, 1 egali sus | 5945 | ~ A6: „vlog” pierdut |
| 51 | cazuri2/14 | ce am putea face cu Alex Velea si Micutzu? | model×1 | `{ talent,  tal_alex_velea, additionalTalentIds: [tal_micutzu], resultType: ideas}` | ideas 1, top Alex Velea + Micutzu 64, 1 egali sus | 5134 | ✓ |
| 52 | cazuri2/15 | O idee de podcast cu Bordea și cineva nou | model×1 | `{unverified: [O idee de podcast cu Bordea și cineva nou]}` | refuz one_talent (checkScope) | 4438 | ✗ A6 |
| 53 | cazuri2/16 | Spune-mi cu cine a lucrat Smiley și propune-mi pe cineva nou pentru o piesă cu el | model×1 | `{ talent,  tal_smiley, collaboration: never_worked, projectType: song}` | people 10, top The Motans 80, 2 egali sus | 5355 | ~ A8: jumătate |
| 54 | cazuri2/17 | Caut trei invitați pentru BigBro Podcast, unul să fie cântăreț și ceilalți comedianți, și să nu fi apărut împreună până acum | model×2 | `—` | AiError | 25216 | ✗ A8 |
| 55 | cazuri2/18 | Ar merge Delia, Smiley și Micutzu împreună într-o campanie? | model×1 | `{ talent,  tal_delia, additionalTalentIds: [tal_smiley, tal_micutzu], resultType: ideas, groupSize: 3, project…` | ideas 1, top Delia (ext) + Micutzu + Smiley (ext) 56, 1 egali sus | 6102 | ~ evaluare citită ca idee |
| 56 | cazuri2/19 | Cât de cunoscută e Antonia pe TikTok? | model×1 | `{unverified: [Cât de cunoscută e Antonia pe TikTok?]}` | refuz generic (model outOfScope / schema transform) | 1253 | ~ refuz; reach-ul e public |
| 57 | cazuri2/20 | Cine e cel mai urmărit artist al nostru? | model×1 | `{unverified: [Cine e cel mai urmărit artist al nostru?]}` | refuz generic (model outOfScope / schema transform) | 1045 | ~ refuz conform docs; reach-ul e public |
| 58 | cazuri2/21 | Care artist e liber în august pentru un concert? | model×1 | `{resultType: people, periodStart: 2026-08-01, periodEnd: 2026-08-31, projectType: live_show}` | people 10, top INNA 59, 10 egali sus | 5350 | ✗ A11 |
| 59 | cazuri2/22 | ce artisti avem pe rap? | model×1 | `{intent: facts, condition: {field: skillIds, value: skl_freestyle_rap}, resultType: people}` | fapte: 1 Talente | 4172 | ✗ A10 |
| 60 | cazuri2/23 | Cine dintre ai noștri n-a apărut niciodată într-un podcast? | model×2 | `{intent: facts, condition: {history: {projectId: prj_bigbro_podcast, scope: descendants, max: 0}}, resultType:…` | fapte: 51 Talente | 11759 | ✗ A10 |
| 61 | cazuri2/24 | Recomandă-mi un artist pentru un eveniment corporate de Crăciun | model×1 | `{resultType: people, projectType: live_show}` | people 10, top INNA 59, 10 egali sus | 2372 | ~ „corporate, Crăciun” pierdute, 10 egali |
| 62 | cazuri3/1 | cu cine ar putea face inna o piesa? prefer pe cineva cu care nu a mai lucrat | model×1 | `{ talent,  tal_inna, collaboration: never_worked, projectType: song}` | people 10, top DOMINO 83, 1 egali sus | 5096 | ✓ |
| 63 | cazuri3/1 | Un featuring pentru MIRA, dar nu trap. | model×2 | `{unverified: [Un featuring pentru MIRA, dar nu trap.]}` | refuz one_talent (checkScope) | 12939 | ✗ A15 |
| 64 | cazuri3/2 | Propune o idee de videoclip pentru Delia și The Motans | model×1 | `{ talent,  tal_delia, additionalTalentIds: [tal_the_motans], resultType: ideas, projectType: music_video}` | ideas 1, top Delia (ext) + The Motans 66, 1 egali sus | 5713 | ✓ |
| 65 | cazuri3/2 | Un featuring pentru MIRA, dar nu trap. | model×2 | `{condition: {not: {field: genreIds, value: gen_trap}},  talent,  tal_mira, resultType: ideas}` | ideas 10, top Alina Eremia + MIRA (ext) 81, 3 egali sus | 9571 | ✗ A15: idee, nu featuring |
| 66 | cazuri3/3 | Propune o idee de videoclip pentru Delia și The Motans | model×1 | `{ talent,  tal_delia, additionalTalentIds: [tal_the_motans], resultType: ideas, projectType: music_video}` | ideas 1, top Delia (ext) + The Motans 66, 1 egali sus | 6098 | ✓ |
| 67 | cazuri3/3 | fă-o mai amuzantă | model×1 | `{ talent,  tal_delia, additionalTalentIds: [tal_the_motans], resultType: ideas, communicationStyles: [comic], …` | ideas 0, top -, 0 egali sus | 2056 | ✗ A16 |
| 68 | cazuri3/3 | și dacă e pe TikTok, 30 de secunde? | model×1 | `{ talent,  tal_delia, ideaConstraints: [{kind: duration, amount: 30, unit: seconds, limit: exact}, {kind: plat…` | ideas 0, top -, 0 egali sus | 2012 | ✗ A16 |
| 69 | cazuri3/3 | fără cântat | model×2 | `—` | AiError | 12771 | ✗ A16 |
| 70 | cazuri3/4 | Am nevoie de cineva pentru o campanie de vară | model×1 | `{projectType: brand_campaign}` | groups 10, top Erika Isac + Killa Fonic 88, 1 egali sus | 1646 | ✗ A13 |
| 71 | cazuri3/4 | doar unul singur, nu perechi | model×2 | `—` | AiError | 5476 | ✗ A8 |
| 72 | cazuri3/5 | Cu cine n-a lucrat încă Delia dintre artiștii noștri? | model×1 | `{ talent,  tal_delia, collaboration: never_worked, includeExternal: false}` | people 10, top Ștefania 84, 5 egali sus | 4981 | ✓ |
| 73 | cazuri3/6 | Cine ar merge pe o piesă cu Irina Rimes? | model×1 | `{ talent,  tal_irina_rimes, projectType: song}` | people 10, top NOUA UNSPE 76, 1 egali sus | 4688 | ✓ |
| 74 | cazuri3/7 | Ce piese au Smiley si Connect-R impreuna? | projectFactQuestion | `{unverified: [Ce piese au Smiley si Connect-R impreuna?]}` | refuz clarify | 3 | ✗ A12 |
| 75 | cazuri3/8 | Am un brand de cosmetice, vreau două influencerițe pentru o campanie pe Instagram | model×2 | `—` | AiError | 11672 | ✗ A6 |
| 76 | cazuri3/9 | cine ar fi bun la un podcast despre masini? | model×1 | `{resultType: people, genreIds: [gen_podcast_interview], skillIds: [skl_auto_content], projectType: video_serie…` | people 0, top -, 0 egali sus | 5709 | ~ 0 rezultate, fără explicație |
| 77 | cazuri3/10 | Pe cine dintre artiștii Global îl văd la Testul Poligraf luna asta? | model×1 | `{ project,  prj_testul_poligraf, periodStart: 2026-12-01, periodEnd: 2026-12-31, divisionIds: [div_global_reco…` | people 10, top Adrian Pov 72, 1 egali sus | 7600 | ✓ |
| 78 | cazuri3/10 | dar fără cei care au mai fost | model×1 | `{condition: {history: {projectId: prj_testul_poligraf, scope: descendants, max: 0}},  project,  prj_testul_pol…` | people 10, top Adrian Pov 72, 1 egali sus | 4040 | ✓ |

## Memoria conversației: ce știe serverul

- **Ce trimite pagina:** `submitQuestion` (`src/app/app/page.tsx:407-469`) → `interpret(text, lang, query)` (`src/app/api-client.ts:47`) → corp `{ text, language, current }`. `current` = Query-ul de pe ecran, inclusiv filtrele schimbate de mână. `language` nu e folosit de `interpretFromStore`.
- **Ce vede modelul:** `interpretUserMessage` (`interpret.ts:110-112`): `Current search: <câmpurile nedefault>` + `Question: <text>`, cu `pairHistory` scos și `connectionPreference: auto`. Fără nume, fără ordinea cardurilor, fără cardul selectat, fără întrebările anterioare.
- **Ce rămâne doar în client:** firul conversației (max. 20 de ture, `sessionStorage`, `conversation-state.ts:90-118`): întrebarea, Query-ul, ordinea id-urilor afișate (`snapshot`), cardul fixat (`pinned`), selecția din fapte (`picked`, max. 3), răspunsurile locale (`replies`). `docs/02-ui/screens/ask.md:74` cere explicit „Never send the transcript … to a model”.
- **După un refuz** Query-ul vechi rămâne `current`: următoarea întrebare rafinează căutarea de dinainte de refuz, nu întrebarea refuzată.
- **Continuări posibile azi și drumul lor:**

| Continuare | Drum | Merge? |
|---|---|---|
| „al doilea”, „compară primul cu al doilea”, „păstrează X și schimbă Y”, „fă-mi o idee cu ei” | client, `followUp.ts` → `replaceMember` / `selectedQuery` (`conversation-state.ts:157-215`) | da, pe formularea exactă și doar pe grupuri/idei (A5) |
| butoanele Selectează / Compară / Schimbă | client, aceleași funcții | da |
| „fără X”, „fără externi”, „doar artiste”, „fără podcast împreună”, „prefer colaborări noi”, „doar piese”, „în 2024”, „dintre ei …” | server, reguli înainte de model | da, pe formularea exactă |
| filtre simple („doar cei din casă”, „only in-house ones”, „fără trap”, „acum pentru martie”) | model, `mode: refine` | 6 din 9 corecte; „și dacă e pe X” adaugă în loc să înlocuiască (A4) |
| revizii de Pitch („mai amuzant”, „30 de secunde”) | caseta din detaliul cardului → `/api/ai/pitch` | da acolo; în chat strică rezultatul (A16) |
| „se potrivesc împreună?”, „de ce sunt ăștia împreună?”, „păstrează-l pe al doilea și găsește-i parteneri”, „înlocuiește-l pe cel extern”, „altcineva în locul primului”, „e mai bun X sau Y?” | nu există | nu (A3) |

Concluzie: conversația ține minte filtrele, nu ecranul. Asta e o decizie de design din docs (`ai.md:218-219`, „The conversation is what is on screen: the model is given the current search, never the previous questions”), dar „ce e pe ecran” a fost redus la Query. Lista și selecția sunt tot „ce e pe ecran”, nu transcript: trimiterea lor nu contrazice regula din `ask.md`.

## Variante de arhitectură pentru înțelegerea intenției

Fapte de pornire (din rulări): modelul înțelege corect ancora, filtrele simple și rafinările de filtre (6 din 9 rafinări de filtre corecte; celelalte: „și dacă e pe X” de două ori (A4) și excluderea cuiva care nu era în listă; toate cele 15 întrebări de casting cu Anchor de Talent sau emisiune au ancora corectă); eșuează acolo unde **nu are formă** (fapte despre doi oameni, operații pe ecran, evaluarea unei selecții, comparație, revizie), acolo unde **regulile îi strică răspunsul** (checkScope, normalizeCasting, groupCountProblems, regula 3) și acolo unde **nu are canal** pentru „am înțeles, dar nu pot filtra”. Variabilitatea nu e o problemă de eșantionare (A13). Promptul actual are ~19.500 de tokeni, cald pe Mac 4–7 s; mediana măsurată 5,4 s, p90 11,7 s (din cauza retry-urilor).

### a) Pas de clasificare a intenției, apoi formulare specifică pe tip
- Cum: apel 1 cu un prompt scurt → `facts | ranked_list | team | evaluate_selection | idea | screen_op | refuse | clarify`; apel 2 cu un prompt dedicat tipului (liste + câmpurile tipului).
- Latență: +1–2 s pentru clasificare (ieșire de câțiva tokeni, dar încă un prefix de ținut cald) + apelul 2 (prompturi mai scurte, 6–12k tokeni, ~3–5 s). Total similar sau mai mare; p90 se îmbunătățește doar dacă dispar retry-urile.
- Operare: 1 + ~6 prompturi de încălzit și ținut în RAM pe Mac (regula 17 se aplică fiecăruia; verificare RAM + SSD pentru fiecare). Risc mare pentru demo.
- Cost: 8–10 zile (prompturi noi, rutare, teste, docs, operare Mac).
- Cod șters: rutele regex înainte de model (straturile 1–2, ~800 de linii).
- Risc: erorile se compun (clasificare greșită → formular greșit, fără întoarcere); două apeluri = două puncte de cădere.

### b) Modelul alege una dintre N forme exacte de cerere (uniune discriminată JSON), serverul execută
- Cum: un singur apel, același prompt rescris; ieșirea e `{"kind": …}` cu câmpurile formei: `search` (Query-ul de azi, dar **cu** `projectFacts`, `pairHistory`, `connectionPreference` permise și `notApplied: string[]`), `screen` (`select | compare | replace_member | keep_and_complete | evaluate_selection | explain | revise_idea`, cu referințe la ce e pe ecran), `refuse` (`reason` + `nearest`, o cerere validă), `clarify` (o întrebare scurtă + 2–3 opțiuni). Clientul adaugă ecranul în mesajul de utilizator (~200–400 de tokeni: ordinea cardurilor cu nume, cardul selectat), deci prefixul cald nu se schimbă. Serverul validează cu Zod și execută determinist (pentru `screen` codul există: `replaceMember`, `selectedQuery`; `explain` = Reasons ale cardului, fără text AI).
- Latență: un apel, 4–7 s; mai puține retry-uri (formele acoperă cererile care azi cad) → p90 mai mic.
- Operare: un singur prompt de încălzit, ca azi.
- Cost: 6–8 zile pentru o persoană cu agenți: schema + prompt cu exemple (2), ecranul în mesaj + operațiile de ecran (2), refuz cu `nearest` + mesaje (1), ștergerea regulilor și înlocuirea testelor de formulare cu teste de intenție pe răspunsuri înregistrate + o suită live pe scenariile de demo (2–3).
- Cod șters: `followUp.ts` (95), `pairQuestion` (184), `projectFactQuestion` (128), `namedPlacement`, `excludeFromSearch`, `splitPreference`, `newExperienceQuestion`, `unsupportedRequest` ca regex, `checkScope` ca regex, `groupCountProblems`, `projectParticipation`, `normalizeCasting` (lista de cuvinte), NIBIRU — ~1.000–1.200 de linii și ~150 de teste de formulare. Rămân: schema, rafinarea, nume/id-uri, istoric neverificabil, contradicții, cache (~570).
- E tool calling? **Nu în sensul din docs.** `AGENTS.md` regula 8 („The model is given no tools to call”) și `product.md` §8 („tool calling by the model”) interzic ca modelul să apeleze funcții, să primească rezultate și să decidă pe baza lor. Aici modelul scrie un singur obiect JSON, nu vede niciun rezultat, nu alege Talente, nu are buclă. Ce se schimbă e `product.md` §5 („Interpret: The user's question → One Query”) și `ai.md` Job 1: ieșirea devine „o cerere” (cele mai multe devin un Query). E o reformulare, dar atinge un principiu din `product.md`, deci cere acordul omului (și al agentului de coordonare). `product.md` §8 („a free chat about the results”) rămâne respectat: operațiile de ecran selectează, înlocuiesc sau explică din Reasons, fără text liber al modelului.
- Risc: promptul crește (descrierea formelor) dar scade prin ștergerea regulilor care azi stau în prompt ca „Never …”; trebuie re-încălzit și re-testat (regula 17). Modelul poate alege forma greșită — dar o alegere e vizibilă pe ecran („Am înțeles: …”), spre deosebire de azi.

### c) Reguli mai puține și mai tolerante
- Cum: păstrăm forma de azi; regex-urile eșuate trimit la model în loc să refuze (A12); `checkScope`/`normalizeCasting`/`groupCountProblems` slăbite; mesaje mai bune.
- Latență: neschimbată.
- Cost: 3–4 zile.
- Cod șters: ~300 de linii.
- Ce nu rezolvă: A1/A2 (fapte despre doi oameni), A3/A16 (ecranul), A8 (două cerințe), refuzurile fără `nearest`. Exact întrebările centrale ale demo-ului rămân pe regex.

### Recomandare: b), în trei pași care pot fi opriți oricând
1. **Fără schimbare de principiu (2 zile):** modelul poate scrie `projectFacts`, `pairHistory`, `connectionPreference` (sunt deja câmpuri de Query, doar ascunse lui, `interpret.ts:35`), plus `notApplied`; accept `excludeGenreIds` ca prescurtare; scot ramurile de nume din `checkScope`, lista din `normalizeCasting`, `groupCountProblems`; o lună fără an = următoarea. Rezolvă A1, A2, A6, A8 (parțial), A9, A11, A12, A15 și o parte din retry-uri.
2. **Ecranul în mesaj + operațiile de ecran (2–3 zile, cere acordul pe §5):** rezolvă A3, A5, A16 și scenariul „schimbă al doilea nume și păstrează restul” pe orice formulare.
3. **Ștergere + teste de intenție (2–3 zile):** fiecare regulă se șterge după ce o suită „aceeași intenție, 5 formulări” trece pe model; testele care cer `model.sent` gol se înlocuiesc cu teste pe răspunsuri înregistrate ale modelului.

De ce b): dovezile arată că modelul nu e verigă slabă la înțelegere, ci la **ce i se permite să scrie**; b) e singura variantă care închide cazurile de demo fără reguli noi pe fraze, păstrează un singur apel și un singur prompt cald (critic pentru Mac), și încape în 2–3 săptămâni alături de frontend. a) dublează operarea Mac-ului fără câștig dovedit; c) lasă exact scenariile de demo pe regex.

## Ce merge și trebuie păstrat
- Rafinările simple de filtre prin model: „doar cei din casă”, „only in-house ones”, „fără trap”, „dar fără cei care au mai fost”, „doar din casă” (6 din 9 rafinări de filtre, `out-a-cazuri1-3.txt`).
- Întrebările „cu cine a lucrat X (anul ăsta / ultimii doi ani)” și „cine a fost invitat la Y”: corecte, deterministe, cu credite (3/3 identice; „colaboart” și „ultmii” înțelese).
- Ideile pentru o pereche numită: „Dă-mi o idee de proiect pentru Delia și Puya”, „ce am putea face cu Alex Velea si Micutzu?”, „Propune o idee de videoclip pentru Delia și The Motans” (6 din 6 cu forma `ideas` corectă; la una s-a pierdut tipul, A6).
- Casting pentru o emisiune existentă, inclusiv „care n-a mai fost” (`history max 0`) și „luna viitoare” → perioadă corectă.
- Logica de Query din `interpret.ts` (rafinarea, `refined`, nume necunoscute, istoric neverificabil, contradicții) și operațiile `replaceMember` / `selectedQuery` din `conversation-state.ts`: sunt baza variantei b.
- Temperatura 0 + cache-ul de răspunsuri: dau reproductibilitate pentru demo (A13).

## Întrebări pentru om
1. **Arhitectura înțelegerii (decizie importantă, de dus și la agentul de coordonare):** aprobați varianta b (o uniune de cereri în locul „One Query” din `product.md` §5 și `ai.md` Job 1)? Recomand da, în pașii de mai sus; pasul 1 nu schimbă niciun principiu și poate începe imediat.
2. **Ecranul trimis la server:** e acceptabil ca Interpret să primească numele și ordinea cardurilor afișate și cardul selectat (nu transcriptul)? Recomand da; `ask.md` interzice doar transcriptul și notițele private.
3. **„De ce sunt ăștia împreună?” și „e mai bun X sau Y?”:** se răspund din Reasons (fără text AI), ca operații `explain` / `compare`? Recomand da; altfel rămân refuzuri.
4. **Refuzurile pentru reach („cel mai urmărit”, „cât de cunoscută e pe TikTok”):** reach-ul e public și rămâne în date; le scoatem din „out of scope” (`product.md`, „popularity rankings”)? Recomand: o listă factuală ordonată după reach, cu sursa.
5. **Filtrul de gen („doar artiste”):** azi există doar pe regex (`pairQuestion`), modelului îi e interzis. Dacă regex-ul dispare, permitem modelului să scrie `gender` doar când întrebarea îl cere explicit (verificat pe cuvinte)? Recomand da, cu verificarea deterministă păstrată.
6. **Caseta separată de revizie a Pitch-ului:** o unificăm cu chat-ul (operația `revise_idea`)? Recomand da (A16), decizie comună cu frontend-ul.

## Ce n-am apucat
- Rulare în aplicație (UI) cu cardul selectat: `trace.ts` nu simulează `pinned`; am acoperit parserul separat (`tools/a-followup.ts`), nu și pașii `verified()` → `setQuery`.
- Modelul hosted: n-am comparat; nu știu cât din A10 (substituții la retry) dispare cu un model mai mare. (Zona F.)
- Engleza am testat-o doar pe 6 ture; refuzurile în engleză (`messages/en.json`) n-au fost citite.
- Relația „Delia și Antonia” (rândul 13): 0 credite directe, legătura indirectă nu e afișată în rezumat; de verificat în UI.
- `evaluationCases.ts` / `evaluationL6Cases.ts` (suitele live existente): n-am rulat; ar trebui transformate în suita „aceeași intenție, 5 formulări”.
- Numărătoarea liniilor pe categorii e manuală (pe funcții), cu marjă de ~10%.
