# C. Pitch și limba română

Agent C, 18 dec. 2026, `main` la `f772257`, Neon v8. Script: `pregatire/explorare/tools/c-pitch.ts`, cazuri în `tools/c-*.json`, ieșiri în `tools/c-out-*.txt`. Model Pitch: Gemma 4 26B A4B (LOCAL_FAST_MODEL), temperatură 0,7, prin `createModelClient` cu `LOCAL_MODEL_MANAGER: "true"`. Promptul de sistem e `PITCH_INSTRUCTIONS` (nemodificat, același în producție; data e în mesajul user).


Comenzi (din rădăcina repo-ului):

```sh
npx tsx pregatire/explorare/tools/c-pitch.ts --prepare                                    # regula 17: încălzește PITCH_INSTRUCTIONS
npx tsx pregatire/explorare/tools/c-pitch.ts --file pregatire/explorare/tools/c-cazuri1.json  # 9 Opportunities × 2 rulări  -> tools/c-out-noi.txt
npx tsx pregatire/explorare/tools/c-pitch.ts --file pregatire/explorare/tools/c-cazuri2.json  # 5 Opportunities + lanțuri de revizii -> tools/c-out-revizii.txt
npx tsx pregatire/explorare/tools/c-pitch.ts --file pregatire/explorare/tools/c-cazuri3.json  # scenarii de demo + engleză -> tools/c-out-demo.txt
npx tsx pregatire/explorare/tools/c-pitch.ts --file pregatire/explorare/tools/c-cazuri1.json --facts-only  # doar faptele -> tools/c-out-fapte.txt
npx tsx pregatire/explorare/tools/c-constraints.ts                                          # vocabularul de revizii, fără model -> tools/c-out-constraints.txt
```

Scriptul cheamă exact `pitch()` din `src/server/ai/pitch.ts` (ce cheamă ruta `src/app/api/ai/pitch/route.ts`), cu Opportunity-ul și Query-ul întoarse de `answerQuery`, golește cache-ul de Pitch înaintea fiecărei rulări și, la revizii, trimite ideea de pe ecran și constrângerile întoarse de versiunea anterioară, ca `revisePitch` + `PitchRequests` din pagina Ask. Query-urile sunt cele scrise de model în Faza 0 / la agentul A (`out-sectiunea6.txt`, `out-a-cazuri*.txt`), reconstruite din câmpurile nedefault. Afișează mesajul user exact (faptele), textul brut al fiecărei încercări, motivul retry-ului și Pitch-ul final.

Volum: **pe 18 dec.** 35 de Pitch-uri noi + 19 revizii = 54 de cereri (55 de apeluri la model); **pe 19 dec.** (altă dată în mesajul user, același prompt de sistem) încă 8 Pitch-uri noi + 1 revizie pe 4 din aceleași Opportunities (`tools/c-cazuri4.json` → `tools/c-out-19dec.txt`), Neon recitit (tot Data Version 8). **Rulările sunt deci pe două date diferite.** Toate după `prepare pitch: ready` (18 dec.: 6 s la prima încălzire; 19 dec.: 13 s, apoi `ready` imediat la fiecare lot). Alți agenți foloseau Mac-ul în paralel: timpii pot include coadă.

## Rezumat

1. **Faptele sunt corecte și sigure; modelul nu inventează aproape nimic.** 0 sume, 0 cifre, 0 afirmații de popularitate, 0 colaborări trecute inventate în 54 de texte (o singură scăpare: „ceilalți doi artiști” apăruți din senin, C7). Problema e inversă: **Pitch-ul nu folosește dovezile**. În 53 de texte finale nu apare niciun credit trecut (nicio piesă, niciun episod); singurele titluri citate sunt destinații (emisiunea Anchor). Promptul cere explicit asta (`pitchPrompt.ts:37`, regula 7).
2. **Ideile se repetă pe tipare fixe, indiferent de oameni.** Videoclip Delia + The Motans: oglindă/reflexie/siluetă în **7 din 7** Pitch-uri noi (RO, TikTok, EN) și în 3 din 4 revizii fără „Altă idee”. Grupuri de comedie (4 grupuri diferite): „Scenariul …” + „improvizează o scenă dintr-un obiect/scenariu” în **9 din 9** Pitch-uri noi; titlul „Scenariul de la Ora Fixă” apare la două grupuri diferite.
3. **Româna: ~1 greșeală vizibilă la 5 texte, niciuna prinsă de verificări.** Cuvinte inexistente („malta de nisip”, „intrația cabinei”, „Improvisarea”), acorduri („ritmul comică”, „ultima cuvânt”, „o scurtmetraj”, „un singur replice absurdă”, „cei doi” pentru Alina Eremia și MIRA), anglicisme din etichetele de date („storytelling” 6, „challenge” 7, „beat” 5, „sample” 3, „de tip” 6 din 53).
4. **Reviziile cu butoane merg mecanic, dar „Altă idee” = loc + obiect aleatoriu dintr-o listă fixă** (`pitchDirection.ts:6-25`): George Tănase, Mihai Bobonete și Nelu Cortea joacă baschet ca să descifreze un cod secret; Selly și Adrian Pov traversează un pod în timpul unei pene de curent.
5. **Vocabularul de revizii citește greșit cereri obișnuite**: „pentru un public mai tânăr” devine „include un public care participă în scenă” și **pică validarea de două ori** (eroare pe ecran), deși modelul a scris corect adolescenți; „mai puțin cântat” devine „include cântat”; „mai scurt” după o durată e blocat.
6. **Timpi (doar cereri calde): Pitch nou median 3,9 s cu lista de formate, 2,1 s fără ea; revizie median 4,2 s.** Retry-uri rare: 2 din 54 (un JSON invalid, +4,1 s; o constrângere greșită, eșec după 4,9 s).

## 1. Pe ce se sprijină ideile: ce primește modelul și ce face cu asta

Faptele (`pitchFacts.ts`) au 4.000–12.600 de caractere. Pentru fiecare membru: tip, Divizie, genuri, segmente de public, platforme, Skills, Persona (toate **editoriale**), plus „selected projects”: **cel mult 3 credite reale** (`pitchCredits.ts`, `MAX_PROJECTS = 3`), din care creditele comune ale grupului consumă din cota fiecăruia. Apoi Reasons fără puncte (`pitchReasons.ts`; la Talent Anchor 4–5 din 6 sunt editoriale: audience, genre, platform, home), „New audience” (segmente), Risks (`reach_gap`, vezi B6) și, dacă nu e idee fixă, **lista tuturor formatelor din catalog** (~50 de rânduri, ~7.500 de caractere).

| # | Opportunity (Query-ul modelului) | Credite reale în fapte | Ce a făcut Pitch-ul cu ele (2 rulări) |
|---|---|---|---|
| 1 | Minte-mă frumos, invitat → Adrian Pov (71) | 1: „Podcast Nefiltrat · Adrian POV” | Nefolosit. Anchor-ul e un **grupaj editorial** („Minte-mă frumos · Ediții cu Adrian Elicopter”, descriere „Grupaj de trei ediții…”): modelul nu știe ce e emisiunea și scrie „Într-un episod din «Minte-mă frumos · Ediții cu Adrian Elicopter»”, „transformă interviul într-un vlog de stil de viață”, „experiment de storytelling vizual”. |
| 2 | Testul Poligraf, invitat nou → iRaffael (77) | 3, foarte bune pentru o idee: „Noaptea Intr-o Casa Bantuita cu iRaphahell si xSlayder!”, „Am Testat Prietenia cu xSlayder Legat in Lanturi!”, LIVE la BGW2024 | Nefolosite. „Challenge de Storytelling”, „povești de gaming extrem”, „momentele în care a simulat calmul în vloguri” (detaliu nesusținut). Ideea bună era la îndemână (casa bântuită la poligraf) și nu a fost luată. |
| 3 | Grup de 3, comedie YouTube → Ionuț Rusu + Bobonete + Cortea (83) | 3 pe membru, 0 comune | „Scenariul de la Cafea” / „Scenariul de pe loc”: improvizează o scenă dintr-un scenariu/obiect. Final „singurul câștigător este publicul” (clișeu). |
| 4 | Tănase + Bobonete + Cortea (83) | Tănase: 3 episoade din aceeași serie („Salariații” Ep. 4, 5, 6); Bobonete: 3 episoade DA BRAVO! ca gazdă; Cortea: 3 | „Scenariul Pierdut” / „Scenariul pe loc”: aproape identic cu cazul 3 (alt grup). Faptele spun corect „no documented direct work together” la toate 3 perechile; Pitch-ul nu pretinde nimic fals. |
| 5 | INNA, piesă, cu cine n-a lucrat → DOMINO (83) | INNA 3, DOMINO 3 (producător pe „Nu ajung acasă”, „De nu-mi dai iubirea ta”, „Unde ești acum”) | Nefolosite. „Beatul de la răsărit” **de două ori**; „sample electronic”, „structurarea ritmului de tip dance”, „imn de club”: etichetele de gen rescrise ca proză. |
| 6 | MIRA featuring, fără trap → Alina Eremia (84) | MIRA 3 (inclusiv „Mentorii”, film), Alina 3, **din care „Tolvia Bank: Cont pentru tineri” = campanie fictivă** | „Dublajul Muzical” / „Dublaj pe ritm”: featuring-ul devine „un clip … scenariu de tip film de ficțiune”; „cei doi performând” (două artiste; anglicism). |
| 7 | Idee videoclip Delia + The Motans (66) | 2 comune: „Rămâi”, „Weekend” (cu rolurile), + 1 + 1 individuale | Nefolosite (promptul spune „Use the credited roles as inspiration”). Oglindă în toate. „pe o malta de nisip”. |
| 8 | Campanie de brand → Erika Isac + Killa Fonic (88) | 3 + 3, **din care „Ornavi: Primăvara Ornavi” și „Kolvano: Gust de festival” = campanii fictive**; Reason „2 of 2 have done a project of type Campanie de brand” vine tot din ele | „Beat-ul de la NIBIRU” **de două ori**; „În cadrul unei campanii de brand pe TikTok” (fără brand, fără brief); „trend de dans”. |
| 9 | Idee Delia + Puya (Engine a ales videoclip) | 3 + 3, 0 comune | „Oglinda din deșert”; Puya (rapper, reality) „oferă un ritm percutant prin gesturi de tip challenge”. |
| D2 | Idee de serie Cătălin Bordea + Micutzu | 2 comune: „A fost o Glumă … Ep. 68” (amândoi gazde), M.C.N. Podcast | Nefolosite; „Scenariul de pe loc” / „Scenariul de la Ora Fixă”. Titlul creditului e brut de YouTube („… I Ep. 68 \| Alex Velea și povestea albumului „13””). |

Dovadă: `tools/c-out-noi.txt`, `c-out-demo.txt` (mesajul user complet sub `[MESAJ USER …]`), `c-out-fapte.txt`.

Concluzie pentru întrebarea „ar convinge un om de la Global?”: faptele care ar convinge (creditele) există, dar sunt puține (≤ 3 pe om, uneori 3 episoade din aceeași serie) și **promptul îi interzice modelului să le folosească ca argument**. Ce rămâne în text sunt etichetele editoriale (gen, skill, persona) traduse în proză: „energie ridicată”, „storytelling”, „ritm de tip dance”.

## 2. Probleme

Notă: problemele mele sunt C1, C2…; ipotezele din predare §8 le scriu „ipoteza C1–C4 (predare)”.

### C1. Pitch-ul nu argumentează din credite: promptul îi cere să nu o facă
- Simptom: în 53 de Pitch-uri finale, 0 credite trecute citate. Delia + The Motans au „Rămâi” și „Weekend” în fapte; ideea nu le pomenește. iRaffael are „Noaptea într-o casă bântuită” și „Legat în lanțuri cu xSlayder”; ideea e „povești de gaming extrem”. Bordea + Micutzu sunt gazdele „A fost o Glumă”; ideea e „Scenariul de pe loc”.
- Cauză: `pitchPrompt.ts:37` (regula 7: „Do not repeat why the people fit: the interface shows it”), plus direcțiile din mesajul user „Skip discussion of audiences, genres, chemistry and the creative process” (`pitchFacts.ts:186`) și „fără să explici de ce a fost ales” (`pitchFacts.ts:196`). Cardul arată în schimb Reasons din etichete (B12). Rezultat: nici cardul, nici Pitch-ul nu spun „au lucrat împreună la X”. Iar faptele au puține credite: `MAX_PROJECTS = 3` pe om, creditele comune consumă din cotă (`pitchCredits.ts:5, 261`), iar selecția poate da 3 episoade din aceeași serie (George Tănase: „Salariații” Ep. 4, 5, 6).
- Dovadă: `tools/c-out-noi.txt`, `c-out-revizii.txt`, `c-out-demo.txt`: `grep "FINAL text" … | grep -o "„[^”]*”"` dă doar destinații (Testul Poligraf ×6, Minte-mă frumos ×5, A fost o Glumă ×1, Backstage cu artiștii ×1).
- Cât de des: 53 din 53.
- Direcția de reparare: Pitch-ul are două părți: „De ce ei” (1–2 propoziții, doar din creditele primite, cu titlul exact) și „Ideea” (2–3 propoziții). Verificare deterministă: orice titlu între ghilimele trebuie să fie în fapte. Faptele primesc argumentele din credite pe care le propune B (§6 din `b-clasament.md`: credite pe tipul cerut, relația cu Anchor-ul, colaborator comun cu proiectele de pe fiecare parte), nu Reasons cu etichete.
- Ce cod se poate șterge sau simplifica: `pitchReasons.ts` (205 linii) se reduce la căile de legătură și creditele comune; din fapte ies „Goal of the search”, „New audience”, segmentele, Persona și `reach_gap` (`riskLine`).
- Legătură: confirmă ipoteza C3 (predare): Pitch-ul moștenește etichetele; **nou**: interdicția vine din prompt, nu din lipsa datelor.

### C2. Aceeași idee pentru oameni diferiți (tipare fixe pe format)
- Simptom: videoclip Delia + The Motans: oglindă/reflexie/siluetă în 7 din 7 Pitch-uri noi (RO ×3, TikTok ×2, EN ×2: „The Mirror Sequence” de două ori) și la „Mai îndrăzneț” („Reflexia din sticlă”: un cerc de oglinzi). Delia + Puya: „Oglinda din deșert”. Comedie: 4 grupuri diferite (Rusu+Bobonete+Cortea, Tănase+Bobonete+Cortea, Smiley+Micutzu, Bordea+Micutzu), 9 din 9 Pitch-uri „Scenariul …” cu aceeași mecanică (improvizează o scenă dintr-un scenariu/obiect găsit); „Scenariul de la Ora Fixă” și „Scenariul de pe loc” apar fiecare la două grupuri. Același titlu la două rulări: „Beatul de la răsărit”, „Beat-ul de la NIBIRU”, „The Mirror Sequence”. Pitch-ul văzut de Alex („Dublajul de la ora 12”) e din aceeași familie.
- Cauză: (1) materialul specific e sărac (C1), deci modelul cade pe modul formatului; (2) direcțiile pe format împing spre același lucru: videoclip „Let each performer introduce a distinctive movement or visual motif … one unexpected final image” (`pitchDirection.ts:115`), serie „Name the exact challenge or prop” (`pitchFacts.ts:198`), plus Skills editoriale „Actorie, Improvizație, Scriere de comedie” → „improvizează un scenariu”; (3) temperatura 0,7 nu schimbă modul. Verificarea de repetiție (`repeatsIdea`, `pitchQuality.ts`) compară doar cu versiunea de pe ecran a aceluiași card, nu între carduri.
- Dovadă: comenzile de mai sus; titlurile: `grep -h "FINAL titlu" tools/c-out-*.txt | sort | uniq -c`.
- Cât de des: la fiecare format testat (videoclip, serie de comedie, piesă: „Beatul/Ritmul de la miezul nopții/răsărit” la INNA + DOMINO în 4 din 5 versiuni).
- Direcția de reparare: ideea pornește dintr-un credit concret al membrilor (C1), nu dintr-o direcție generică. Pentru demo: în sesiune, trimite titlurile ideilor deja arătate pe alte carduri ca „evită aceste premise” (docs cer deja „avoid repeating it on another idea”, ai.md „Data changes during generation”).
- Ce cod se poate șterge sau simplifica: direcțiile pe format din `pitchDirection.ts:101-133` și blocurile din `pitchFacts.ts:182-204` (vezi C5).
- Legătură: nou (zona Pitch); legat de ipoteza C3 (predare) prin datele editoriale.

### C3. „Altă idee” alege un loc și un obiect la întâmplare dintr-o listă fixă
- Simptom: „Altă idee” dă George Tănase, Mihai Bobonete și Nelu Cortea „pe un teren de baschet” descifrând „un cod secret”; Selly și Adrian Pov „traversează un pod vechi” când „o pană de curent” îi lasă în întuneric; iRaffael și „o umbră care se mișcă singură … lângă o piscină”; Delia + The Motans „o cabină foto” + „o voce misterioasă”, apoi „un pod” + „două valize identice”.
- Cauză: `anotherDirection` (`pitchDirection.ts:72-76`) adaugă în mesaj „folosește aceste elemente de ficțiune: <loc> și <obiect>”, alese prin hash din 17 locuri × 19 obiecte (`pitchDirection.ts:6-25`). Fiecare rezultat de mai sus e exact o pereche din listă. Aceleași liste alimentează `songDirection` și `historyDirection`.
- Dovadă: `tools/c-out-revizii.txt`, lanțurile „Altă idee” la R1, R2, R3, R5 (coada mesajului e afișată sub `[coada mesajului de revizie]`).
- Cât de des: la fiecare „Altă idee” (4 din 4) și la orice Pitch nou cu `pairHistory`.
- Direcția de reparare: „Altă idee” = altă mecanică pornită de la **alt credit sau alt Skill** al unui membru (de ex. al doilea credit din listă), nu un decor aleatoriu. Varietatea vine din material, nu din zaruri.
- Ce cod se poate șterge: `places`, `devices`, `startingPoint`, `anotherDirection`, `songDirection`, `historyDirection` (~110 linii).
- Legătură: nou.

### C4. Greșeli de română care trec de toate verificările
- Simptom (din 53 de texte finale, toate validate):
  - cuvinte inexistente: „pe o malta de nisip” (Delia + The Motans), „se apropie de intrația cabinei” (R1, „Altă idee”), titlul „Improvisarea de 30 de secunde” (R2);
  - acord: „gestionează ritmul comică”, „citește un singur replice absurdă”, „înainte de expirarea cronometru”, „transformă ultima cuvânt”, „într-o scurtmetraj”, „povești de gaming extrem”, „care termină cu amândoi” (lipsește „se”), „cei doi performând” (Alina Eremia și MIRA);
  - calcuri și anglicisme, majoritatea din etichetele de date: „storytelling” (6 texte), „challenge” (7), „beat” (5), „sample” (3), „de tip …” (6: „ritm de tip dance”, „gesturi de tip challenge”), „performând”, „experiment de storytelling vizual”;
  - fraze forțate de reguli: „30 de secunde de videoclip pe TikTok încep cu Delia…” (regula „Start the text with the duration in digits”, `pitch.ts:158-159`); finaluri goale: „un final neașteptat care lasă totul în suspens”, „singurul câștigător este publicul”.
- Cauză: (1) modelul de 26B la 0,7 face greșeli de acord în română; (2) datele dau cuvinte englezești ca etichete (Skills „Storytelling”, „Challenge-uri”; tipul „Cântăreț” la masculin și pentru Delia, MIRA, Alina Eremia), iar promptul cere „use their documented skills”; (3) verificările de limbă (`pitchQuality.ts:languageProblems`) sunt liste de greșeli văzute o dată: `rasoace|acompaniamantul|meio-tempo|studio-ul|studiou|reinterpretaaza|improvriz…|pe escenario|… acoustic|elemente de act` (`pitchQuality.ts:88`), 18 + 16 substantive pentru „un/o” (`:77-78`), titluri „pe de lataie|in the of…” (`:63`). Nu pot prinde o greșeală nouă. „recastifică” (văzut de Alex) n-ar fi fost prins nici el.
- Dovadă: liniile `FINAL` din `tools/c-out-noi.txt` (cazurile 2, 6, 7, 9), `c-out-revizii.txt` (R1, R2), `c-out-demo.txt` (D1, D3). Nicio încercare n-a fost respinsă pentru `language` (câmpul `log:` arată regulile).
- Cât de des: ~1 text din 5 are o greșeală pe care un vorbitor o vede imediat; 1 din 2 are un anglicism.
- Direcția de reparare: (a) etichete românești în date pentru Skills și tip de Talent cu gen (zona D); (b) instrucțiunile de stil o singură dată, în română, în promptul de sistem (C5); (c) o verificare generală în loc de liste: un al doilea apel scurt „corectează doar ortografia și acordul, nu schimba nimic altceva” sau modelul de 31B pentru Pitch (de măsurat; întrebare pentru om). Nu încă un regex.
- Ce cod se poate șterge: lista de greșeli punctuale (`pitchQuality.ts:85-90`), lista de titluri (`:63-65`), listele de substantive (`:74-84`), cu testele lor.
- Legătură: nou.

### C5. Mesajul către model: instrucțiuni suprapuse, în două limbi, repetate în mesajul user
- Simptom: la ideea Delia + The Motans mesajul user are, după fapte, **6 paragrafe de direcții** (`pitchFacts.ts:182-204` + `pitchDirection.ts:126-131`), în engleză și română amestecate; „three short sentences” apare de 4 ori, „Verifică acordurile” de 3 ori, „platform at the start” de 3 ori. Unele se contrazic: „Use the credited roles as inspiration” față de „Pitch a performance video … visual motif”; „Choose a real location” față de „without relying on stock props or optical illusions” (și iese oglinda). La cardurile care nu sunt idei fixe, faptele conțin toată lista de formate din catalog (~50 de rânduri, ~7.500 de caractere), cu descrieri tăiate la 70 de caractere.
- Cauză: fiecare problemă văzută a primit încă un paragraf condiționat în `pitchFacts.ts`/`pitchDirection.ts`, în mesajul user (care nu e cache-uit pe Mac), nu o regulă în promptul de sistem.
- Dovadă: `[MESAJ USER …]` în `tools/c-out-noi.txt` cazul 7; timpi: mediana primei încercări 3,9 s cu lista de formate (`c-out-noi.txt`, mesaje 11.100–12.600 de caractere) față de 2,1 s fără ea (`c-out-demo.txt`, 4.000–4.500 de caractere), același model, aceeași lungime de răspuns.
- Cât de des: la fiecare apel.
- Direcția de reparare: promptul de sistem conține regulile de stil și câte un paragraf scurt pe format (song, music_video, video_series, live_show), în limba Pitch-ului; mesajul user conține doar faptele. Lista de formate doar când omul cere „Într-un format existent” sau când Anchor-ul e un Project, și doar formatele potrivite tipului. Schimbarea atinge promptul: regula 17 (încălzire, verificare SSD).
- Ce cod se poate șterge sau simplifica: `ideaDirection`, blocurile de direcții din `pitchFacts.ts:182-204`, paragraful „Scrie natural…” (`:189-193`).
- Legătură: nou; aceeași formă ca ipoteza C1 (predare) la Interpret: reguli adăugate pe simptome.

### C6. Vocabularul de revizii citește greșit cereri obișnuite
- Simptom (`npx tsx pregatire/explorare/tools/c-constraints.ts` → `tools/c-out-constraints.txt`, apoi live în `c-out-revizii.txt`):
  - „pentru un public mai tânăr” → `feature audience, include` → instrucțiunea „Explicitly include an audience participating in the scene”. Modelul a scris corect („un grup de adolescenți îi urmează mișcările”), dar verificarea cere cuvântul „public/spectatori” → **respins de două ori → `ai_invalid_output`** → pe ecran „Noua idee nu a respectat cerințele” (R1, 4,9 s).
  - „mai puțin cântat” → `singing include` (opusul); „fără dialoguri lungi” → `dialogue exclude` (mai strict decât cererea).
  - „mai scurt” după o durată păstrată → `mergeConstraints` întoarce `null` → interfața blochează trimiterea („Scrie noua durată sau elimină durata păstrată…”), serverul refuză (`pitch.ts:153`). „jumătate de minut”, „fără muzică”, „in format reels” nu sunt recunoscute.
  - Cererile nerecunoscute („mai amuzant”, „mai serios”, „mai emoționant”) merg o singură dată și **nu se păstrează** (decât cu bifa „Păstrează indicația”): după „mai amuzant” → „pe TikTok, 30 de secunde”, ideea Delia + The Motans s-a întors la oglindă („Oglinda din parcul de noapte”), umorul a dispărut.
- Cauză: `directions()` (`src/shared/pitchConstraints.ts:57-81`) caută cuvinte (`audience: public|publicul|spectatori…`, `:49`) și o negație imediat înainte; nu înțelege „mai puțin” sau „public mai tânăr” (public țintă, nu public în scenă). Docs (ai.md „Revising the idea”) cer păstrarea doar pentru vocabularul recunoscut.
- Dovadă: mai sus. Ce merge: „pe TikTok, 30 de secunde” → durată + platformă, respectate în 4 din 4 revizii și păstrate la revizia următoare; „fără cântat” păstrat; „de pe TikTok pe Instagram”, „nu pe YouTube ci pe TikTok” corecte.
- Cât de des: orice cerere despre public sau cu „mai puțin”; „mai scurt” după orice durată.
- Direcția de reparare: scoate `audience` din trăsăturile verificate (sau acceptă doar „publicul votează/participă”); „mai puțin X” nu e nici include, nici exclude (doar text); „mai scurt” cu durată păstrată = durata mai mică cu un pas, sau trimis ca text fără blocare. Cererile nerecunoscute se păstrează implicit pentru lanțul de revizii al aceluiași card (decizie de docs, întrebare pentru om).
- Ce cod se poate șterge sau simplifica: trăsătura `audience` și regex-ul ei; ramura `return null` pentru „mai scurt”; bifa „pin” dacă păstrarea devine implicită.
- Legătură: confirmă A16 (agentul A: reviziile tastate în chat merg la Interpret); nou pentru caseta de revizie.

### C7. Scăpări de format și de distribuție pe care verificările nu le văd
- Simptom:
  - „mai amuzant” la Delia + The Motans: „ceilalți doi artiști apar brusc în cadru purtând măști de animale” (persoane inventate; `fixedCastProblems` verifică doar că fiecare membru e numit, `pitchChecks.ts:111-131`).
  - Piesă INNA + DOMINO, „Într-un format existent” → „Într-un episod din «Backstage cu artiștii»”: un Project **propus, valoare demonstrativă**, iar piesa devine episod. Featuring MIRA + Alina Eremia (fără `projectType`) devine „un clip … scenariu de tip film”.
  - Trio Tănase + Bobonete + Cortea, „Într-un format existent” → „A fost o Glumă”, deși faptele spun „People already on it: … Nelu Cortea” (promptul interzice, `pitchPrompt.ts:23`).
  - „fără cântat” pe o piesă: Pitch-ul păstrează textul aproape identic (INNA „adaugă textul”); la Delia + The Motans, textul e **identic** cu versiunea anterioară, doar titlul schimbat.
- Cauză: verificările de format (`ideaProblems`) acoperă doar `song` cu cuvinte de video și `live_show` cu episoade; reviziile „existent” nu au destinațiile filtrate după tip.
- Dovadă: `tools/c-out-revizii.txt` R1, R2, R4; `c-out-noi.txt` caz 6.
- Cât de des: 4 din 19 revizii.
- Direcția de reparare: „Într-un format existent” primește doar formatele potrivite (tip, fără cei deja pe ele, fără Projects propuse), calculate de cod; dacă nu există, butonul nu apare. O revizie fără schimbare (text identic) se reîncearcă sau se spune „Ideea respectă deja cererea”.
- Ce cod se poate șterge: —
- Legătură: nou; parțial ipoteza C3 (predare) prin datele demo.

### C8. Date fictive și titluri brute ajung în Pitch
- Simptom: campaniile fictive apar ca „selected projects” (Erika Isac: „Ornavi: Primăvara Ornavi”; Killa Fonic: „Kolvano: Gust de festival”; Alina Eremia: „Tolvia Bank: Cont pentru tineri”) și susțin Reason-ul „2 of 2 have done a project of type Campanie de brand”. Projects propuse („Backstage cu artiștii”, „Concert de primăvară”…, descriere „Proiect propus, valoare demonstrativă”) sunt în lista de formate și unul a fost ales ca destinație (C7). Anchor-ul „Minte-mă frumos · Ediții cu Adrian Elicopter” e un grupaj de catalog: modelul îl scrie ca nume de emisiune (2 din 2 în primul lot). Titluri brute copiate: „TESTUL POLIGRAF (Detectorul de Minciuni)” (6 texte), „A fost o Glumă cu Micutzu și Bordea I Ep. 68 | Alex Velea…”.
- Cauză: `pitchCredits.ts` nu deosebește Brands fictive; `pitchFacts.ts:126-136` listează și Projects propuse; datele (zona D).
- Dovadă: `tools/c-out-noi.txt` cazurile 1, 6, 8; `c-out-revizii.txt` R4.
- Cât de des: orice card cu un membru care are campanie fictivă (toți cei 10+ cu campanii) și orice „Într-un format existent”.
- Direcția de reparare: decizia din predare §5 (golirea valorilor demo) rezolvă campaniile și proiectele propuse; verifică după golire că `pitchFacts` nu mai primește nimic marcat demo. Pentru Anchor-ul grupaj: Pitch-ul primește seria-părinte (dacă există) sau un nume scurt; titlurile curate sunt la zona D.
- Ce cod se poate șterge: ramurile „planned, has not happened yet” din `pitchCredits.ts:291`, `pitchReasons.ts:53-63, 196-203` și `pitchFacts.ts:134` dacă nu mai există Projects propuse (docs întâi).
- Legătură: confirmă „Separat, datele” (predare §8) și decizia §5.

### C9. Validările: multe linii, aproape nimic prins
- Simptom: din 55 de apeluri, 2 respinse: 1 JSON invalid (verificarea generică din `modelClient.ts`), 1 constrângere citită greșit (C6, fals pozitiv). Nicio regulă de text (`claim`, `language`, `format`, `number`, `money`, `next_steps`, `sentences`, `platform`) n-a respins nimic, deși au trecut 10 greșeli de română (C4) și 4 scăpări de format (C7).
- Cauză și dimensiune: Pitch are **1.486 de linii fără teste** (15 fișiere) și 1.168 de linii de teste. Din ele, ~480 sunt reguli pe textul generat: schema și cifrele/banii (`pitch.ts:23-84`), `pitchChecks.ts` (131), `pitchQuality.ts` (92), `constraintProblems` (`pitchConstraints.ts:47-59`), `directions`/`mergeConstraints` (`src/shared/pitchConstraints.ts`, 127, folosit și de interfață), `proposesReturn` (`pitchSeries.ts`), `sentences.ts` (23). Scrise pentru cazuri punctuale: lista de greșeli (`pitchQuality.ts:88`), titlurile „pe de lataie” (`:63`), substantivele de gen (`:77-78`), `inventedRecording` (`pitchChecks.ts:104`, o frază engleză și una română despre „demo vechi”), `popularityProblems` (6 regex-uri RO/EN), `ideaProblems` (2 regex-uri). Încă ~140 de linii sunt direcții de prompt în cod (`pitchDirection.ts` 133, blocurile din `pitchFacts.ts`). Istoric: 14 commit-uri pe `pitchQuality/Checks/Direction`, ultimele 3 în 17–18 dec. („retry repeated drafts, language slips and unsupported popularity claims”).
- Dovadă: câmpul `log:` din `tools/c-out-*.txt` (`attempt1=invalid_json`, `attempt1=custom attempt2=custom`); `wc -l src/server/ai/pitch*.ts`.
- Cât de des: —
- Direcția de reparare: păstrează verificările structurale și sigure (lungimi, 2–5 propoziții, cifre și bani, platforme nepermise, toți membrii numiți, nicio altă persoană din catalog numită, titlurile citate există în fapte, durata și platforma cerute). Scoate listele punctuale (C4) și `inventedRecording`; păstrează `popularityProblems` doar dacă un test live arată că prinde ceva. Calitatea limbii se rezolvă la sursă (C4, C5), nu prin retry.
- Ce cod se poate șterge: ~120–150 de linii de regex-uri punctuale și testele lor; `pitchDirection.ts` aproape tot (C3, C5).
- Legătură: același tipar ca ipoteza C1 (predare) la Interpret: reguli pe simptome; nou pentru Pitch.

### C10. Repetarea se vede și a doua zi (19 dec.)
- Simptom: pe 19 dec., aceleași 4 Opportunities: Delia + The Motans → „Oglinda de pe malul apei” de două ori, cu **„pe o malta de nisip” din nou** (a doua oară în 11 Pitch-uri pentru această pereche: e o greșeală recurentă, nu o întâmplare); „Altă idee” → „un semn înțeles greșit într-o bibliotecă” (perechea din listă, C3); Tănase + Bobonete + Cortea și Bordea + Micutzu → **„Scenariul de la Ora Fixă”** din nou la amândouă grupurile. Greșeli noi: „paginile zboră”, „restul repliilor”, „scenarii de comedie incompletă”, „În cadrul «TESTUL POLIGRAF…»”.
- Cauză: C1, C2, C4; data din mesajul user nu schimbă nimic din ce produce tiparul.
- Dovadă: `npx tsx pregatire/explorare/tools/c-pitch.ts --file pregatire/explorare/tools/c-cazuri4.json` → `tools/c-out-19dec.txt`.
- Cât de des: 9 din 9 cereri din 19 dec. repetă tiparul formatului.
- Direcția de reparare: C1, C2, C4.
- Ce cod se poate șterge: —
- Legătură: confirmă C2 și C4.

## 3. Validări, retry-uri și timpi (doar cereri calde)

| Lot | Cereri | Retry | Eșec final | Median total | Min–max | Mesaj user |
|---|---|---|---|---|---|---|
| Pitch nou cu lista de formate (18 dec., `c-out-noi.txt`) | 18 | 0 | 0 | **3,9 s** | 2,0–6,4 s | 11.100–12.600 car. |
| Pitch nou, idei fixe + EN (18 dec., `c-out-demo.txt`) | 12 | 0 | 0 | **2,1 s** | 1,4–3,6 s | 4.000–4.500 car. |
| Pitch nou înaintea reviziilor (18 dec., `c-out-revizii.txt`) | 5 | 1 (JSON invalid) | 0 | 4,0 s | 3,9–8,4 s | |
| Revizie (18 dec., `c-out-revizii.txt`) | 19 (+1 refuzată local, 13 ms) | 1 (constrângere `audience`) | 1 | **4,2 s** | 3,4–4,9 s | + ideea + cererea |
| Pitch nou + 1 revizie (19 dec., `c-out-19dec.txt`) | 9 | 0 | 0 | 2,5 s | 1,7–7,3 s | |

- Retry: 2 din 63 de cereri cu model (3%). JSON invalid → +4,1 s (8,4 s total). Constrângere `audience` → două respingeri, `ai_invalid_output`, 4,9 s pierdute și eroare pe ecran (C6).
- A doua rulare a aceluiași mesaj e mai rapidă (ex. 4,0 → 2,1 s): worker-ul de 26B păstrează în RAM secvențele recente (`models.md`, 8 secvențe), deci prima deschidere a unui card plătește prelucrarea mesajului user.
- Lista de formate costă ~1,5–2 s la fiecare Pitch nou (C5). Revizia e puțin mai lentă decât Pitch-ul nou (mesajul e mai lung cu ideea și cerințele).
- Concluzie: Pitch-ul e rapid și stabil tehnic. Pentru demo nu timpul e problema, ci conținutul.

## 4. Valoarea pentru demo

Ce ar impresiona (văzut în rulări):
- Răspuns în 2–4 s, mereu pe platforma permisă, fără cifre, bani sau popularitate inventate; durata și platforma cerute („pe TikTok, 30 de secunde”) respectate și păstrate la revizia următoare (4 din 4).
- Câteva idei bune când materialul e bun: „Erori de editare” (Adrian Pov îi arată lui Selly greșelile din vlogurile de familie, apoi competiție de improvizație), „Cabina foto din pădure”, Smiley + Micutzu „Scenariul pierdut” (scenariul e o scrisoare de amor veche), Testul Poligraf în engleză. Corecte, dar generice.

Ce ar strica impresia, în ordinea gravității:
1. Un om de la Global care știe artiștii vede că ideea nu are legătură cu ce au făcut (C1): nici „Rămâi”, nici casa bântuită a lui iRaffael, nici „A fost o Glumă” la Bordea + Micutzu.
2. Apasă „Altă idee” de două ori și primește baschet cu cod secret sau un pod cu valize (C3); compară două carduri de comedie și vede „Scenariul de la Ora Fixă” la amândouă (C2).
3. O greșeală de română în primul text citit („malta de nisip”, „ritmul comică”, „cei doi” pentru două artiste) (C4).
4. Tastează „pentru un public mai tânăr” și primește eroare (C6); tastează „mai scurt” și butonul nu merge.
5. Emisiunea apare cu numele de grupaj („Minte-mă frumos · Ediții cu Adrian Elicopter”) sau cu titlul brut în majuscule; o campanie fictivă sau un proiect demonstrativ apare ca destinație (C8).

### Ce trebuie reparat ca Pitch-ul să fie sigur în 4 scenarii de demo

| Scenariu | Azi | Minimul necesar |
|---|---|---|
| A. „O idee pentru Delia și The Motans” (doi artiști aleși, videoclip) | oglindă în toate versiunile; „malta” | C1 (ideea pornește de la „Rămâi”/„Weekend” și le citează), C5 (o singură direcție de videoclip în promptul de sistem), C4 (etichete românești + corectură) |
| B. „Următorul invitat la Testul Poligraf” | idee generică „storytelling”, creditele bune nefolosite | C1 (cel puțin un credit al invitatului folosit în mecanică), C4 (scoase anglicismele din Skills) |
| C. „O serie de comedie cu trei oameni” (sau grupul ales Tănase + Bobonete + Cortea) | „Scenariul …” la toate grupurile | C1 + C2 (premisa din credite diferite ale fiecăruia; anti-repetiție între carduri), C3 („Altă idee” fără listă de decoruri) |
| D. Revizie live: „mai amuzant” → „pe TikTok, 30 de secunde” | merge, dar umorul se pierde la a doua cerere; „pentru un public mai tânăr” → eroare | C6 (păstrarea cererilor nerecunoscute pe lanț, scoasă trăsătura `audience`, „mai scurt” fără blocare) |

Plus pentru toate: golirea datelor demo (C8, decizia §5) și re-rularea acestor 4 scenarii pe data și datele zilei de demo (regula 17), cu 3 rulări fiecare, citite de un vorbitor nativ.

## 5. Verificarea finală a promptului Pitch (models.md, „Prompt checks”, pasul 4)

- 19 dec. 2026, ~00:23 (Europe/Bucharest), `main` la `f772257`, Data Version 8.
- Promptul de sistem Pitch de pe `main` (`PITCH_INSTRUCTIONS`, 8.100 de caractere, nemodificat), prin `createModelClient.prepareModel("pitch", …)`: **`ready`** (imediat).
- Producție: `POST https://globalconnect.sergiulefter.com/api/ai/prepare` cu `{"page":"/app"}` (pregătește Interpret și Pitch pentru Ask) → HTTP 200, **`{"state":"ready"}`**.
- Nu am verificat ce versiune de Worker rulează în producție (`npx wrangler deployments status` nu e la îndemână fără acces), deci nu pot confirma că producția rulează `f772257`; `ready` confirmă doar că promptul cerut de producție e în RAM.
- **SSD: nimic de verificat.** Nu am schimbat niciun prompt, listă, model sau setare; am folosit doar promptul existent. Nu am citit jurnalele worker-ului și nu am atins cache-urile.
- Nu am pornit `npm run dev` / `dev:cloud`, deci nu există tab-uri sau procese de oprit.

## Ce merge și trebuie păstrat
- Faptele Pitch-ului vin din Active Data după id, fără Fee, Budget, Reach, bio (`pitchFacts.ts`): 0 sume, 0 cifre, 0 afirmații de popularitate în 62 de texte finale.
- Căile de legătură sunt spuse onest („have no documented direct work together; Cătălin Bordea has worked with both…”) și modelul nu le transformă în colaborări (trio-ul, MIRA + Alina Eremia, INNA + DOMINO).
- Pitch-ul refăcut din Engine (`engineOpportunity`, `pitch.ts:104-117`): cardul nu poate fi falsificat din request.
- Constrângerile din vocabular (platformă, durată, „fără cântat”, „de pe X pe Y”) se detectează corect, se respectă și se păstrează pe lanț (4 din 4 la TikTok 30 s).
- Viteza: 2–4 s median, retry 3%. Engleza merge (`c-out-demo.txt` E1, E2).
- „O revizie eșuată lasă versiunea anterioară intactă” (`page.tsx:241-243`): eroarea din C6 nu pierde ideea de pe ecran.

## Întrebări pentru om
1. Pitch-ul poate spune „de ce ei” din credite (C1)? Recomand **da**: 1–2 propoziții cu titluri din fapte, verificate determinist; e exact viziunea „AI-ul argumentează din credite” (predare §4) și se leagă de varianta B a agentului B.
2. Cererile tastate nerecunoscute („mai amuzant”) se păstrează implicit pentru reviziile următoare ale aceluiași card (C6)? Recomand **da**, cu chip-ul vizibil și „×” pentru scoatere; bifa „Păstrează indicația” dispare. Cere schimbare în ai.md („Revising the idea”).
3. Corectura limbii: al doilea apel scurt de corectură pe 26B, sau Pitch pe modelul de 31B (C4)? De măsurat ambele pe cele 4 scenarii de demo (regula 17 pentru fiecare). Recomand întâi C5 + etichete românești, apoi măsurătoarea.
4. „Într-un format existent” rămâne buton? Recomand să apară doar când codul găsește formate potrivite (C7); altfel îl scoatem (și predarea §6 îl listează printre butoanele neexplicate).
5. Lista de formate din catalog rămâne în fiecare Pitch (C5)? Recomand doar la cerere sau cu Anchor Project.

## Ce n-am apucat
- N-am testat Pitch-ul pe carduri cu poziții (`positions`), `pairEvidence`, `capacityWarning` sau Brand Anchor.
- N-am testat bifa „Păstrează indicația” (note) și nici „Șterge tot” din `PitchRequests`; doar logica serverului.
- N-am rulat Pitch-ul pe datele golite de valori demo (simularea lui B, `b-demo.ts`); trebuie verificat că `pitchFacts` nu mai primește campanii fictive și Projects propuse.
- N-am verificat în interfață cum arată Pitch-ul (eticheta `card.aiLabel`, versiunile, erorile), doar în script.
- N-am reprodus „recastifică” și „Dublajul de la ora 12”; tiparul e același (C2, C4).
- Prototipul pentru C1 (fapte din credite + „de ce ei”) nu există; ar fi pasul următor, dar schimbă promptul (regula 17) și docs-urile (ai.md Job 3) întâi.
