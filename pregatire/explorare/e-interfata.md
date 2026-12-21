# E. Interfață (Ask, card, detalii, chat, telefon)

Agent E, 18–19 dec. 2026, `main` la `f772257`, Neon v8. Cod citit: `src/app/app/page.tsx`, `src/components/*` (OpportunityCard, CardDetail, Conversation, FactList, ProjectFactList, IdeaFormats, SelectionActions, FiltersPanel, Header, Composer, Globe, globe-*), `messages/ro.json`/`en.json`, `src/app/globals.css`.

**Dovezi produse de mine** (toate în `pregatire/explorare/`):
- `tools/e-api.mjs` -> `tools/e-out-api.txt`: `POST /api/opportunities` (doar citește) pe 13 Query-uri; `tools/e-stats.mjs` -> `tools/e-out-stats.txt`: statistici pe 86 de carduri.
- `tools/e-shot.mjs`: capturi cu Chrome headless prin CDP (fără pachete în repo, profil temporar), cu `emulation` la 1440/1024/375 px (`mobile`, touch). Capturile sunt în `e-capturi/*.png` (nume citate mai jos). Query-ul se pune în `localStorage` și se apasă „Reia ultima căutare”; pentru capturile cu panou de detalii am pus `aiOn:false`, ca să nu se pornească Pitch (model).
- Claude in Chrome nu era conectat ("extension not connected"), de aceea CDP.
- Nu am apelat nimic care scrie. Am apelat `POST /api/ai/interpret` doar cu „cat costa inna” (regex `outsideScope`, înainte de model: fără apel la model).

Aplicația a fost pornită de mine cu `npm run dev:cloud` (PID 20312, portul 3000); o opresc la final.

Verificări de rute (localhost:3000): `/app` 200, `/app/edit` 200, `/api/meta` 200, `/api/talents/tal_inna` 200, **`/talents/tal_inna` 404** (vezi I14).

---

## 1. Inventarul a tot ce apare pe ecran

Legendă „Rol”: **E** = esențial (cine / de ce / ce urmează), **D** = detaliu (util la cerere), **Z** = zgomot (de scos sau de mutat). Capturi: `inna-1440.png` (clasat, Talent Anchor), `s6-1440.png` (grupuri), `s1-1440.png` (factual), `s9-1440.png` (Projects), `s10-1440.png` (project facts), `i-idea-1440.png` (idee cu nume fixe), `d-inna-1440.png`/`d-groups-1440.png` (detalii), `f-filters-1440.png`.

### 1.0 Cadrul permanent (toate tipurile)

| Element | Cheie -> text RO | Sursa | Rol |
|---|---|---|---|
| Logo + „Global Connect” | `nav.product` | static | D |
| Navigare „Întreabă” / „Editează” | `nav.ask` / `nav.edit` (+ număr de propuneri) | `meta.pendingProposalCount` | D |
| Select „Pornind de la” (`oricine` implicit) | `ask.anchor` / `ask.anchorNone` | `query.anchorType/anchorId` | E (punct de pornire) dar eticheta e jargon |
| Control „Explorează / Persoane / Grup de 2 / Grup de 3” (Select „Rezultat” când Anchor = Talent: Persoane, Grup de 2/3, Proiecte, Idei pentru 2/3) | `globe.explore`, `ask.resultPeople`, `ask.resultGroup`, `enum.resultType.projects`, `ask.ideas`, `filters.resultType`="Rezultat" | `query.resultType/groupSize` | E dar 4–7 opțiuni, „Explorează” nu e un tip de rezultat |
| Buton „Filtre” + număr | `ask.filters` | `chips` din `PANEL_FIELDS` | D |
| Comutator „AI” + „Local / LLM” + „RO / EN” | `nav.aiSwitch`, `nav.modelLocal`, `nav.modelHosted`, `nav.langRo/En` | `useApp()` | Z pentru un om nou (operare, nu căutare) |
| Titlu panou „Conversație”, „Conversație nouă”, buton „istoric N”, (mobil) buton Glob | `chat.thread`, `chat.new`, `chat.previous`, `globe.browse` | `chat.turns` | D |
| Balon cu întrebarea (sau „Căutare din filtre” când nu există text) | `chat.filters` | `turn.question` | D; „Căutare din filtre” apare și după „Reia ultima căutare”/URL, deși omul n-a scris nimic (Z) |
| „Filtre modificate · N” (pliat), din a 2-a tură | `chat.changed` | diferență de chip-uri | Z (am văzut „8” la o întrebare simplă în predare §6) |
| Rând de chip-uri + „+N” + „Șterge tot” | `filters.*`, `results.moreChips`="+{n}", `results.clearAll` | `chipsFor(query)` | vezi §3 |
| „▸ Obiectiv · Echilibrat” (pliat) | `filters.goal`, `enum.goal.*` | `query.goal` | Z (se vede doar pe `rank`+`results`; nu se vede ce schimbă) |
| Composer: placeholder „Continuă sau întreabă altceva…” + săgeată + istoric | `chat.follow`, `ask.homePlaceholder`, `ask.recent` | local | E |
| Indiciu sub Composer | `chat.hint` „Încearcă «Îmi place varianta a doua» sau selectează un rezultat.” / `chat.factHint` | local | D (singurul loc care spune că chat-ul înțelege „a doua”) |
| Bară de selecție deasupra Composer (după „Selectează”/„Detalii”) | `chat.actions`/`chat.replace`/`chat.exclude`, `chat.clear` | `pinned`/`picked` | vezi §3 |
| Badge „N” în stânga jos | — | Next.js dev | **doar în dev**, nu e produs (nu apare în build) |

Număr de elemente de text **înainte de primul rezultat**, la 1440 px, pe `inna-1440.png`: balon, titlu, „Versiunea datelor”, „Profil de punctaj”, 2 chip-uri + „+2” + „Șterge tot”, „Obiectiv” = 9; primul card începe la ~44% din înălțimea ecranului. La 375 px primul card începe la ~55% și e tăiat de Composer (`inna-375.png`).

### 1.1 Listă clasată de persoane (Talent / Project Anchor sau fără Anchor)

Captura `inna-1440.png`; date: `e-out-api.txt` S3–S5, S13.

| Element | Cheie -> text RO | Sursa (câmp) | Rol |
|---|---|---|---|
| Titlu „10 persoane pentru **INNA**” | `results.answerPeople`; fără Anchor: `history.people` „Talente ordonate · 3” | `list.length`, `anchor.name` | E (dar „Talente ordonate” e jargon) |
| „Versiunea datelor 8” | `results.dataVersion` | `answer.dataVersion` | Z (și în fiecare tură veche, `Conversation.tsx:PriorTurns`) |
| „Profil de punctaj · Inițial/Muzică/Marketing” | `history.resolved` + `history.baseline/music/…` | `resolveProfile(query.profile, tip)` | Z |
| Linie preferință de legături (dacă ≠ auto) | `preference.*` + `preference.help.*` | `query.connectionPreference` | Z |
| Notă „N persoane nu sunt afișate: indisponibilă…” | `results.hidden` | `answer.hidden` | D |
| Notă capacitate (Project Anchor) | `capacity.openings/missing/unknown/individuals` | `answer.capacity` | D/Z (2–3 rânduri tehnice) |
| Card 1 (mare): „Locul 1” | `card.rank` | index | Z (poziția e deja în ordine) |
| – nume + tip + punct de Divizie + „Extern” | `enum.talentType.*`, `card.external` | `members[].name/type/divisionId/isExternal` | **E (cine)** |
| – „306K urmăritori”, trend ↗/—/↘, „Onorariu necunoscut” / „~ sumă” / „≥ sumă” | `card.reach`, `card.feeAbout/AtLeast/feeUnknown` | `members[].reach/reachTrend/fee` | reach D; **onorariu Z** (valoare demo; „necunoscut” la 47 din 86 de carduri) |
| – „Potrivit ca {roluri}” | `card.fits` | `fitsRoles` | D (doar cu Project Anchor) |
| – scor mare 84 + bară | `ScoreMark` | `score` | vezi §6 (domină, dar 5/10 căutări au egalitate pe 1) |
| – „De ce primul” + „față de X” + 1–2 rânduri ↑ (Reason: label · propoziție) + 1 rând ↓ | `card.whyFirst`, `card.whyFirstVs`, `reason.*.label`, `reasonSentence` | `whyFirst(o, second)` din `reasons[]` | **E (de ce)** în intenție; în practică: „Egal cu DOMINO la fiecare parte: ordinea lor nu contează.” (`card.equal`) în 5 din 10 căutări |
| – Risc (≤2 rânduri) + „+N” | `risk.*`, `card.moreRisks` | `risks[]` | E (ce urmează) numai când e real; 31 din 33 de riscuri sunt `reach_gap` |
| – „?1” | `card.unknownCount` (doar `title`) | `unknowns.length` | **Z**: 86/86 carduri au ≥1, în toate cazurile `availability_not_checked` (întrebarea nu are perioadă) |
| – buton „Detalii” | `card.openDetail` | — | E (ce urmează) |
| „Selectează” / „Compară” sub fiecare card | `chat.use`/`chat.selected`, `chat.compare`/`chat.comparing` | local | vezi §3 |
| Cardurile 2–10: „02”, nume+tip, scor mic, reach+onorariu, „Avantaj · {propoziție}” sau „Punct forte · …”, risc într-un rând + „+N” + „?N” | `card.edge`, `card.strength` | `edgeOf(o, list)` | E (cine), „Avantaj” = D, restul Z |
| „Arată încă 7 rezultate” / „Arată doar primele 3” | `chat.more/moreOne/less` | `previewCount = 3` | D |

### 1.2 Grupuri (de 2 sau 3)

Captura `s6-1440.png`, `s6-375.png`. Titlu: `results.answerGroups` „3 grupuri”. Card: o unitate pe membru (punct, nume, tip, „Extern”), apoi „1,6M urmăritori ≥ sumă” (suma reach-ului, suma onorariilor cunoscute), „De ce primul / Egal cu nr. 2 la fiecare parte” (`card.numberTwo`), „?1”, „Detalii”. Pe Glob: etichete „01 Mihai Bobonete”, „01 Nelu Cortea”, „01 Ionuț Rusu”, „02 George Tănase”, „03 Dan Frînculescu”: **numărul e rangul grupului, nu al persoanei** (un membru în mai multe grupuri ia rangul cel mai bun, `disc.md`): pe Glob apare „01” de trei ori pentru trei oameni diferiți.

Esențial: cine sunt cei trei, de ce merg împreună (în date: `reason.connection.groups` „Perechi care au lucrat împreună: 0; legate printr-un colaborator: 3”), ce urmează. Zgomot: „Compatibilitatea grupului” nu apare pe card (doar la idei), scorul 83 mare, „Obiectiv”, „Profil de punctaj · Divertisment”, „Gen Comedie” (chip).

### 1.3 Idee cu nume fixe (ex. Delia + The Motans)

Captura `i-idea-1440.png`. Ordinea pe ecran: titlu „O idee cu Delia și The Motans” (`results.ideaOne`), „Versiunea datelor”, „Profil de punctaj · Muzică”, **bloc „Format ales automat · Videoclip”** (`formats.selected`) cu 3 paragrafe de dovezi („Proiecte distincte · 5 · ANALOG (Symphonic Version) - Delia x Andrei Tudor x Bogdan Mihai x Orchestra… · Principal · 2026” etc., `formats.projects` + `names.project` + rol + an), „▸ Cum a fost ales formatul?” (`formats.why`, 2–3 propoziții de regulă internă: „Au prioritate proiectele directe. Fiecare serie sau festival se numără o singură dată…”), buton „Încearcă alt format · Piesă” (`formats.try`) **urmat de dovezile formatului alternativ** (paragraf „The Motans · Proiecte distincte · 2 …”, care arată ca o continuare a primului), chip-uri („Pornind de la Delia”, „Împreună cu The Motans”, „+1”), „Obiectiv”, apoi **cardul**: „Videoclip · Idee nouă”, Delia (Extern), The Motans, „Compatibilitatea grupului 66 + bară + iconiță Detalii”, „1,3M urmăritori Onorariu necunoscut”, „?1”, „Selectează”. Cu AI pornit, detaliile se deschid automat și arată Pitch-ul (`page.tsx:setQuery idea:true`).

Rol: cardul (cine + idee) și dovada pentru format sunt esențiale; „Format ales automat”+ paragrafele + regula + alternativa = ~25 de rânduri înaintea cardului (Z/D); „66” nu înseamnă nimic (B11); „Extern” pe Delia (divizia „Colaboratori externi”) contrazice ideea de „artistă principală”.

### 1.4 Projects pentru un Talent (Result Type „Proiecte”)

Captura `s9-1440.png`. Titlu „10 proiecte pentru Delia”, notă „Proiecte fără suficiente locuri compatibile · 5.” (`capacity.excluded`), apoi card: „Locul 1”, titlul proiectului, „Show live · Propus”, „Potrivit ca Principal” (sau `capacity.unknown`: „Proiectul nu precizează locurile disponibile. Verifică dacă sunt suficiente.”), „Profil de punctaj · Divertisment”, scor 65, „De ce primul față de Fugiți de acasă · Sezonul 3” cu ↑ Experiență, ↑ Skill-uri, ↓ „Public · Fugiți de acasă · Sezonul 3 stă mai bine aici”, „?2”, „Detalii”. Pe Glob romburi cu „01 Concert de primăvară”, „02 Fugiți de acasă · Sez…”, „03 Videoclip de colabora…” (nume tăiat cu „…”). **Concert de primăvară și „Videoclip de colaborare pop-dance” sunt proiecte propuse inventate (demo, predare §5.2)** și ies pe locul 1 și 3.

### 1.5 Project facts (întrebări despre proiecte și relații)

Captura `s10-1440.png`. Titlu „Delia · Piese (5)” (`credits.heading`), „Versiunea datelor”, chip „Mod de căutare **Piese**”, două paragrafe (`history.recorded` „Doar pe baza datelor documentate. Lipsa unui credit nu dovedește că evenimentul nu a avut loc.”; `credits.recordings` „Numărăm interpretările principale și colaborările vocale de pe piese și din videoclipuri. Înregistrările asociate se numără o singură dată.”), apoi cardurile de credite: dată, tip, titlu brut YouTube, rol + sursă. Primele 3, apoi „Arată încă 2 rezultate”. Pentru relații (`S11`): `credits.via`, „Doar participări comune · 2” (`credits.lineups`), „Credite de arhivă neincluse în total · N”. Fără scor, fără Pitch, fără „Detalii”. **Cea mai curată vedere din aplicație.** Zgomot: chip-ul „Mod de căutare Piese”, titlul „Căutare din filtre”, cele două paragrafe (D, ar trebui o notă „i”), Globul e doar decor (titlu „CĂUTARE · Delia”, nicio evidențiere).

### 1.6 Listă factuală de persoane (ex. Poligraf ≥ 2 ca invitat)

Captura `s1-1440.png`, `s1-375.png`. Titlu „Talente care îndeplinesc criteriile · 10” (`history.total`), „Versiunea datelor”, chip „Mod de căutare **Listă factuală**” + „+1”, „Șterge tot”, paragraful `history.recorded`, apoi per persoană: punct+nume+tip+„Extern”, „80K urmăritori · Colaboratori externi” (nume de Divizie), „Participări documentate · 2” (`history.credits`), **un singur credit** („Adrian Elicopter vs. Petre Ștefan: Testul Poligraf · Invitat · 2025”) deși contorul spune 2, „Adaugă la selecție · Adrian Elicopter” (`chat.pickName`), iconiță „Detalii” (panou cu toate creditele). Ordinea: alfabetică (B10). Rol: nume + număr + dovadă = E; divizia, „Mod de căutare”, „Adaugă la selecție”, `history.recorded` = Z/D.

### 1.7 Refuz / clarificare (`out_of_scope`) și pauză pe criterii neverificabile

- **Refuz** (`interpret` întoarce `warnings:[{code:"out_of_scope"}]`, `query.unverified=[text]`; verificat: „cat costa inna” -> `warnings:[{"code":"out_of_scope","params":{}}]`): pagina **nu adaugă tură în conversație** (nici balonul întrebării) și nu rulează Query-ul (`page.tsx:456-458`). Mesajul apare ca `Notice info` în zona `status` a Composer-ului (`page.tsx:659-670`, `Composer.tsx` `role="status"`, `max-h-[20dvh]`), **deasupra casetei, nu în fir**, cu prefixul `warnings.outOfScopePrevious` „Rezultatele sunt de la căutarea anterioară.” când există un Query. Text: `warnings.out_of_scope` „Nu pot răspunde la asta. Încearcă «Cine s-ar potrivi ca invitat la Testul Poligraf?»” (exemplu fix) sau `warnings.<reason>` (a-intelegere.md, tabelul refuzurilor). Nu există butoane de ieșire (nu poți apăsa pe exemplu).
- **Pauză** (`query.unverified.length` sau `campaign_history_unavailable`): titlu „Căutare suspendată” (`history.paused`), chip „Date insuficiente · {text}” (`filters.unverified`), `Notice`: „Catalogul nu poate verifica «{text}». Modifică sau elimină criteriul pentru a continua.” (`history.unverified`), pentru NIBIRU în plus `history.missingCampaign`/`history.noCoverage`, butonul „Filtre” (nu „Elimină criteriul”). `answer.opportunities` e gol. Cod: `page.tsx:781-789`.

### 1.8 Panoul de detalii (`CardDetail.tsx`), același pentru toate rezultatele clasate

Capturi `d-inna-1440.png`, `d-inna-375.png`, `d-groups-1440.png`. Blocuri de sus în jos:

| Bloc | Cheie -> text | Sursa | Rol |
|---|---|---|---|
| Rând fix „← Înapoi la listă”, „1 / 3”, ‹ › | `card.backToList`, `card.position` | — | E |
| „Pentru INNA” + nume (xl) + tip + Divizie | `card.forAnchor` | `answer.anchor`, `members[]` | E |
| Scor 83 + „Potrivire cu criteriile tale” | `card.scoreNote` / `card.compatibility` | `score` | vezi §6 |
| „Cum sunt legați” (linie de metrou, desenată animat) | `card.connected`, `card.pathNone` | `connectionPaths[]` | **E (de ce): cel mai bun bloc**; Globul desenează același lucru |
| Pitch (cu AI): „Generat de AI”, titlu, text, „Altă idee / Mai îndrăzneț / Într-un format existent”, câmp „Cere o schimbare: mai amuzant, pe TikTok…”, chip-uri „Păstrează pentru versiunea următoare”, „Șterge tot”, „Păstrează indicația și în versiunile următoare”, „Durata, platformele și indicațiile recunoscute se păstrează automat.” | `card.aiLabel`, `card.pitchAnother/Bolder/Existing`, `pitchConstraints.*` | `/api/ai/pitch` | E (ce urmează) dar ~9 controale sub 6 rânduri de text |
| Poziții / „Colaborări după rol” / „Condiții pentru grup” / „Roluri atribuite” | `filters.positions`, `filters.pairHistory`, `filters.groupConditions`, `history.assigned` | `positionTalentIds`, `pairEvidence`, `groupEvidence`, `assignments` | D (doar când există) |
| „De ce acest scor”: 8 Reasons, fiecare cu propoziție + „15 / 15” + bară; cele neaplicabile apar cu „Nu face parte din această întrebare” | `card.whyScore`, `reason.*`, `reason.notApplicable` | `reasons[]` | D; **6 din 8 rânduri sunt „Nu face parte…”** la căutările fără Anchor (S5); la `d-inna-375.png` ecranul 2 e deja „Skill-uri: Nu face parte din această întrebare” |
| „Roluri și skill-uri”, „Public nou”, „Persona” (energie · tip energie · stil · reach) | `card.rolesSkills`, `card.newAudience`, `card.persona` | `fitsRoles`, `audienceExpansion`, `members[].energy*` | D; „Persona” e jargon |
| „Riscuri” (Notice per risc), „Nu se știe” (Notice per necunoscut) | `card.risks`, `card.unknowns` | `risks[]`, `unknowns[]` | D (aceleași „Diferență mare de reach…” și „Disponibilitatea nu e verificată…” ca pe card) |

Pe desktop panoul înlocuiește lista în panoul stâng (560 px la 1440), iar bara „✓ DOMINO · Exclude · ✕” (SelectionActions) rămâne lipită jos. Sub 1024 px e foaie întreagă (`Panel`).

---

## 2. Jargonul: ce e vizibil acum și ce propun (cu cheia exactă din `messages/ro.json`)

Paritate `ro.json` / `en.json` (script `node -e` pe cele două fișiere): **731 de chei în fiecare, identice**, aceleași placeholder-e în toate; `src/i18n/i18n.test.ts` verifică același lucru. 39 de valori sunt identice între limbi, toate legitime (nume proprii și enum-uri: `enum.platform.*`, `nav.modelLocal`, `card.pitch`, `card.persona` etc.). „recastifică” **nu există** în `messages/`, `src/` sau `docs/`: vine din textul Pitch scris de model (zona agentului C).

Reguli de scriere propuse (ca să nu se mai strecoare jargon): (1) o frază care începe cu un verb sau cu persoana, nu cu un substantiv-etichetă („Talente ordonate”); (2) „persoane” peste tot (cum cere `i18n.md`: „People” pentru Talent); (3) un singur cuvânt pentru un singur lucru; (4) nicio valoare internă (versiune, profil) pe ecran; (5) niciun „Nu face parte din această întrebare” (se ascunde rândul).

| Cheie | Text RO acum | Unde se vede | Propunere (limbaj de utilizator) |
|---|---|---|---|
| `results.dataVersion` | Versiunea datelor {n} | sub orice titlu și în fiecare tură veche | scos de pe ecran (`design-system.md` „Never”: „Development status in the interface (data source, version links)”; `ask.md` îl cere totuși, vezi I13). Dacă trebuie păstrat: într-un subsol „Date actualizate la {data}” |
| `history.resolved` (+ `history.baseline/music/entertainment/marketing/auto`) | Profil de punctaj · Inițial | sub titlu; și pe cardul de Project | scos (dispare odată cu scorul). Varianta cu scor: „Evaluat pentru: muzică” |
| `history.people` | Talente ordonate · {n} | titlu, fără Anchor | „{n} persoane care se potrivesc” |
| `history.total` | Talente care îndeplinesc criteriile · {n} | titlu, listă factuală | „{n} persoane care îndeplinesc cerințele” (mai bine: fraza întrebării, ex. „10 persoane invitate de cel puțin 2 ori la Testul Poligraf”: necesită un text de condiție, backend) |
| `history.filteredPeople` | Talente afișate · {n} | titlu, `view==="filtered"` | „{n} persoane” |
| `history.facts` | Listă factuală | titlul Globului, chip | „Doar fapte, fără clasament” |
| `filters.intent` | Mod de căutare | chip „Mod de căutare **Listă factuală**”, panou | „Ce vrei să vezi”; valori: `history.rank` „Rezultate ordonate” -> „Recomandări”, `history.facts` -> „Fapte din date”, `credits.mode` „Istoric proiecte” -> „Proiectele cuiva” |
| `filters.goal` + `enum.goal.*` | Obiectiv · Public similar / Public nou / Echilibrat | `<details>` „Obiectiv” sub chip-uri; panou | „Public țintă”: „Același public” / „Public nou” / „Amestec”. Sau scos de pe fir și lăsat doar în Filtre |
| `ask.anchor`, `filters.anchor` | Pornind de la | select din Header, chip, mobil | „Pentru”; chip-ul „Pornind de la INNA” se scoate când select-ul îl arată deja |
| `filters.resultType` | Rezultat | chip „Rezultat **Persoane**”, select | „Arată”; chip-ul apare doar dacă ≠ implicit (acum apare mereu cu un Anchor, `query-chips.ts:103-104`) |
| `reason.home.label` / `.internal` / `.external` / `.groups` | Din casă / Din grup / Extern / Din grup: 2 din 3 | primul card (De ce primul), detalii | „Din echipa Global” / „Face parte din Global” / „Colaborator extern” / „2 din 3 sunt din Global” |
| `card.external` | Extern | badge pe orice unitate de membru | „Din afara Global” (pe Delia, artistă principală, „Extern” sună greșit; vine din Divizia „Colaboratori externi”, date) |
| `positions.label` + `filters.talentId` | Poziția 1 · Mihai Bobonete / Talent · Mihai Bobonete | `PositionEvidence` pe card, detalii | „Locul 1: Mihai Bobonete”; fără repetarea „Talent ·” (`condition-labels.ts:31`) |
| `filters.genreIds` / `filters.gender` / `reason.genre.label` / `enum.anchorType.genre` | **Gen** / **Gen** / Gen / Gen | chip „Gen Comedie”, panou, `card.behind` („Gen · X stă mai bine aici”) | 4 sensuri într-un cuvânt: genreIds -> „Gen artistic” (sau „Stil muzical”), gender -> „Gen (persoană)”, `reason.genre.label` -> „Stil comun”, anchorType.genre -> „Gen artistic”. În plus `filters.communicationStyles`=„Stil” se ciocnește cu „Stil”: -> „Stil de comunicare” (există deja `proposal.field.communicationStyle`) |
| `chat.use` / `chat.selected` | Selectează / Selectat | sub fiecare card | „Alege” / „Ales” (vezi §3) |
| `chat.pickName` / `chat.removeName` | Adaugă la selecție · {name} / Scoate din selecție · {name} | sub fiecare rând din lista factuală | „Alege pe {name}” / „Renunț la {name}” (sau checkbox cu `aria-label`) |
| `chat.actions` | Continuă cu selecția | bara de deasupra Composer după „Selectează”, pentru Project sau persoane alese din fapte | „Ce facem cu {nume}?” (butoane directe: „Propune o idee cu ei”, „Proiecte în care s-ar potrivi”) |
| `chat.exclude` / `chat.excludeName` / `chat.excludeShown` / `chat.note` | Exclude / Exclude · {name} / Exclude și celelalte persoane din listă / Motiv opțional · doar în această filă | aceeași bară | „Scoate-o din listă” / „Scoate pe {name}” / „Scoate și pe celelalte {n} din listă” / „Notă pentru tine” |
| `chat.ideas` / `chat.projects` | Idee de proiect / Proiecte potrivite | aceeași bară | „Propune o idee cu ei” / „Proiecte în care s-ar potrivi” |
| `chat.changed` | Filtre modificate · {n} | sub balonul întrebării | scos sau „Ce s-a schimbat” |
| `chat.filters` | Căutare din filtre | balon fals de utilizator | scos (omul nu a scris nimic) |
| `chat.restore` | Reia de aici | sub fiecare tură veche | „Revino la acest răspuns” |
| `card.rank` | Locul {n} | primul card | scos (ordinea o arată poziția) |
| `card.edge` / `card.strength` | Avantaj / Punct forte | cardurile 2–10 | variantă B: scos (lasă faptele); varianta A: „Mai bun la:” |
| `card.equal` | Egal cu {name} la fiecare parte: ordinea lor nu contează. | primul card în 5 din 10 căutări | „La egalitate cu {name}: aceleași motive”; mai bine, nu se mai produce (B1) |
| `card.unknownCount` (doar `title` pe „?1”) | {n} informații lipsă | iconiță „?1” pe 86/86 de carduri | scos de pe card; o singură linie la nivel de listă: „Disponibilitatea nu e verificată: alege o perioadă” (`unknown.availability_not_checked`) |
| `risk.reach_gap` | Diferență mare de reach între {names} | 31 din 33 de riscuri | scos (B6): reach-ul se arată ca fapt („2K vs 8,4 mil. urmăritori”) numai la campanii |
| `card.persona` | Persona | bloc în detalii | „Profil public” sau scos (energie/stil sunt etichete editoriale) |
| `card.unknowns` | Nu se știe | bloc în detalii (gol în predare §6) | „Ce nu știm” și ascuns când e gol |
| `card.whyScore`, `card.points`, `reason.notApplicable` | De ce acest scor / 15 / 15 / Nu face parte din această întrebare | detalii | varianta A: „Cum s-a calculat” + doar Reasons aplicabile; varianta B: dispare |
| `reason.connection.groups` | Perechi care au lucrat împreună: 0; legate printr-un colaborator: 3; fără legătură: 0 | detalii, grupuri | „Nicio pereche n-a lucrat direct împreună; toate trei sunt legate prin colaboratori comuni” (și numele colaboratorilor) |
| `reason.audience.*` | Segmente de public comune: 2 din 4 | motivul principal pe card | „Același public cu INNA pe 2 din 4 tipuri de public” („segment” e termen intern) |
| `card.pitch` | Pitch | titlu bloc | „Idee de proiect” |
| `card.pitchExisting` | Într-un format existent | buton sub Pitch | „Pe un format deja existent” (ascuns când ideea e nouă, `PitchRequests.tsx:ready`) |
| `formats.selected` / `formats.try` / `formats.projects` / `formats.why` | Format ales automat · Videoclip / Încearcă alt format · Piesă / Proiecte distincte · 5 / Cum a fost ales formatul? | blocul de format de la idei | „Propunem: videoclip” / „Vezi și ca piesă” / „5 proiecte de acest fel” / „De ce videoclip?” |
| `filters.profile` (+ `history.auto/baseline/music/entertainment/marketing`) | Profil de punctaj: Automat / Inițial / Muzică / Divertisment / Marketing | panou Filtre, chip | scos cu scorul; altfel „Ce contează mai mult” |
| `filters.connectionPreference`, `preference.*` | Legături: Automat / Descoperire / Echilibrat / Chimie demonstrată + „Favorizează un colaborator comun. La grupurile pentru un proiect anume, colaborările repetate primesc mai multe puncte.” | panou Filtre, chip, linie sub titlu | „Oameni care…”: „Oricum / Care n-au mai lucrat împreună / Care au mai lucrat împreună” (B recomandă „neutral” implicit) |
| `filters.condition`, `history.criterion`, `history.test`, `history.add`, `history.addHistory`, `history.andJoin/orJoin`, `history.and`, `history.link`, `history.min/max` | Condiții / Câmp din profil / Istoricul proiectelor / Adaugă condiție / Adaugă istoric / ȘI / SAU / Toate condițiile / Tip de participare / Minimum de proiecte | constructorul din Filtre | gruparea sub „Condiții avansate”; nume de om: „Câmp din profil” -> „Ce criteriu”, „Tip de participare” -> „Cum a participat” |
| `filters.positions`, `positions.help` | Cerințe pe poziții | Filtre | „Cine trebuie să fie în echipă” |
| `filters.groupConditions`, `groupRules.operator/count/at_least/…` | Condiții pentru grup / Regulă / Membri / Cel puțin | Filtre | „Reguli pentru echipă: cel puțin 1 membru care…” |
| `filters.roleSlots` | Un rol pentru fiecare talent | Filtre, chip | „Fiecare persoană cu alt rol” |
| `filters.unverified`, `history.paused`, `history.unverified` | Date insuficiente / Căutare suspendată / Catalogul nu poate verifica „…”. Modifică sau elimină criteriul pentru a continua. | pauză | titlu: „Nu pot verifica «{text}»”; buton „Elimină criteriul” (acum „Filtre”) |
| `results.empty` | Nicio oportunitate nu se potrivește acestor filtre. | listă goală | „Nimeni nu se potrivește cu aceste filtre.” („oportunitate” e termenul din glosar) |
| `history.limited` | Talentele interne apar primele. În fiecare grup, ordinea este dată de mărimea audienței… pentru a vedea scorurile. | când nu e Anchor și nu e tip de proiect | „Fără un punct de pornire nu pot ordona după potrivire; arăt întâi persoanele din Global, apoi după numărul de urmăritori.” |
| `chat.counts` | 118 talente · 369 proiecte · 10 branduri | ecranul gol | „118 persoane · 369 proiecte” (cele 10 branduri sunt fictive și se ascund: predare §5.2) |
| `warnings.out_of_scope` și restul `warnings.*` | exemplu fix „Cine s-ar potrivi ca invitat la Testul Poligraf?” | refuz | vezi E8 și a-intelegere.md A14 |
| EN: `history.people`, `history.total`, `history.filteredPeople`, `chat.counts`, `history.limited` | Ranked Talents, Qualifying Talents, Talents shown, talents | EN | „People”, conform `i18n.md` („Words the interface must use”) |

Termeni pe care îi **păstrez** (se înțeleg): „Extern”/„Din afara Global” (cu înlocuirea de mai sus), „Detalii”, „Filtre”, „Compară”, „Potrivit ca {rol}” (cu „Principal” -> „Artist principal”: `enum.role.lead`), „Participări documentate”, „Sursă · host”.

---

## 3. Butoane și chip-uri neexplicate

Cum le-ar citi un om nou, pe cod (`page.tsx`, `SelectionActions.tsx`, `FilterChip.tsx`, `PitchRequests.tsx`) și pe capturi.

| Element | Unde apare | Ce face de fapt | Când apare | Cum îl înțelege un om nou |
|---|---|---|---|---|
| „**+5**” (cu `+N`) pe rândul de chip-uri | `FilterChipRow`, sub titlu (`results.moreChips`); `title`/`aria-label` spune „Încă N filtre: …. Deschide Filtre” doar la hover | deschide panoul Filtre; ascunde chip-urile care nu încap | mereu când lățimea nu ajunge: **la 375 px e singurul chip vizibil** (`s1-375.png`: „+2” fără niciun nume) | „5 ce?” |
| „**+1**” pe card (`card.moreRisks`) | după primul risc din `CheckLine`, pe rânduri 2–10 | „mai sunt N riscuri” | doar când un card are >1 risc (grupuri cu `reach_gap` pe mai multe perechi) | același „+N” ca mai sus, alt înțeles |
| „**?1**” pe card | `CheckLine`, iconiță `CircleHelp` + număr, `title` „1 informații lipsă” | numără `unknowns[]`; nu e un buton | **86 din 86 de carduri** (aproape sigur `availability_not_checked`) | „ce e de verificat?”, nu duce nicăieri; un număr care nu variază nu informează |
| „**Selectează**” / „**Selectat**” | sub fiecare card clasat (`CardActions`) | `pin(id)`: fixează cardul (nu deschide detalii), apare bara de sus „✓ nume · [Exclude/Schimbă un membru/Continuă cu selecția] · ✕”, Globul îl evidențiază | mereu pe liste clasate | „selectez pentru ce?”: nu spune că ce alegi devine punctul de pornire pentru următoarea cerere („schimbă-l pe al doilea”) |
| „**Compară**” / „**Alege încă o variantă**” | lângă „Selectează”, când sunt >1 carduri și nu e listă filtrată | bifează cardul; la al doilea deschide `Comparison` (tabel cu cele 8 Reasons și riscurile, fără ierarhie) | `canCompare` | cel mai clar buton, dar rezultatul e un tabel de puncte (dispare cu scorul; variantă B: compară faptele) |
| „**Adaugă la selecție · X**” / „**Scoate din selecție · X**” | sub fiecare persoană din lista factuală | adaugă în `picked` (max 3), activează `chat.actions` | doar liste factuale | „selecție” e un cuvânt nou; nu spune pentru ce |
| „**Continuă cu selecția**” (`chat.actions`) | bara de deasupra Composer | desface „Idee de proiect” / „Proiecte potrivite” (+ pentru o singură persoană „Exclude”, pentru grup „Schimbă un membru”) | cu persoane alese din fapte sau cu un Project fixat | nu se vede ce se află în spate; un buton pentru 2–5 acțiuni |
| „**Exclude**” / „**Schimbă un membru**” | aceeași bară (eticheta depinde de context: `canReplace`, `single`) | scoate persoana din rezultate sau înlocuiește un membru păstrând restul | după „Selectează” sau după „Detalii” (deschiderea fixează cardul: `d-inna-1440.png` arată „✓ DOMINO · Exclude · ✕” fără să fi apăsat „Selectează”) | „Exclude” fără obiect: ce exclude? |
| „**Altă idee**”, „**Mai îndrăzneț**”, „**Într-un format existent**” | sub Pitch, în detalii (cu AI pornit) | trimit textul butonului ca cerere de revizie la `/api/ai/pitch` (`onRevise(t(key), retained)`) | „Într-un format existent” doar pe idei care nu sunt „idee nouă” | primele două se înțeleg; „Într-un format existent” nu spune ce format; sunt 3 butoane + un câmp + 3 note de explicație pe același loc |
| „**Obiectiv · Echilibrat**” | `<details>` sub chip-uri, doar la `intent=rank` și `view=results` | deschide un `SegmentedControl` (Public nou/Similar/Echilibrat) care reface căutarea fără AI | mereu pe liste clasate | arată ca un titlu de secțiune, nu ca un control |
| „**Încearcă alt format · Piesă**” | `IdeaFormats` | `projectType=song` și rulează din nou | la idei cu format automat | clar, dar urmat de dovezi care par ale formatului ales |
| „**Revino la alegerea automată**” | sub titlu, la idei cu format ales de om | șterge `projectType` | `data.query.projectType` setat | ok |
| „**Arată încă 7 rezultate**” | sub primele 3 | extinde lista | >3 rezultate | clar |
| „**Reia de aici**” | sub fiecare tură veche | reia Query-ul acelei ture (cu date curente) | din a 2-a tură | nu spune că rulează din nou și poate schimba ordinea |
| „**istoric N**” (iconiță ceas + număr) | antet panou | derulează la începutul conversației | când există ture vechi | iconiță fără text |
| „**Șterge tot**” | capătul rândului de chip-uri | `explore()` (golește firul, Query-ul și selecția, nu doar filtrele) | ≥2 chip-uri șterse | pare „șterge filtrele”, de fapt „conversație nouă” |
| „**Filtre**” (cu număr) | Header | deschide panoul; numărul = chip-uri din panou (`PANEL_FIELDS`), nu filtre active totale | mereu | panoul are ~25 de controale (27 apariții de controale în `FiltersPanel.tsx`) (§2: `f-filters-1440.png`) |
| „**Local / LLM**”, „**AI**” | Header | alege modelul / oprește Composer-ul | mereu | operare internă, nu căutare |
| „**Detalii**” (cu iconiță) | pe card și sub Glob | deschide panoul | mereu | clar |
| „**Explorează**” (în control) | Header | `explore()`: golește tot | mereu | nu e un tip de rezultat, dar stă lângă „Persoane/Grup de 2/Grup de 3” |

Concluzie: din 8 butoane/chip-uri citate de Alex, 3 sunt zgomot pur (`?1`, „Obiectiv”, „+N” de la riscuri), 3 sunt acțiuni utile cu nume prost („Selectează”, „Continuă cu selecția”, „Adaugă la selecție”) și 2 se pot păstra cu explicație („Compară”, butoanele de Pitch).

---

## 4. Ce primește interfața de la `POST /api/opportunities` (verificat, citire)

`tools/e-api.mjs` -> `tools/e-out-api.txt`. Aplicația nu cheamă modelul pentru nimic din tabel (doar `interpret` o face, înainte). Latențe pe Neon, dev: prima cerere 868 ms (rece), apoi 51–116 ms. Mărimi: 0,8 KB (pauză) – 21 KB (10 carduri).

| Caz (Query) | Chei `Answer` | Ce vede utilizatorul |
|---|---|---|
| S1 factual, Poligraf ≥2 invitat | `facts[10]` (fiecare cu `credits`, `skillIds`, `audienceSegmentIds`), `opportunities[]` gol | listă factuală (§1.6) |
| S3 Project Anchor, invitați | `opportunities[10]` cu `reasons` (8), `risks`, `unknowns`, `connectionPaths`, + `capacity` | clasat (§1.1); locul 1 Adrian Pov 71 |
| S4 Talent Anchor INNA, `never_worked`, piesă | 10 carduri; reach_gap pe 8 | clasat; DOMINO 83 |
| S5 oameni fără Anchor | 3 carduri, toate 59, `reasons` aplicabile: doar `experience` și `home` | 3 persoane la egalitate; în detalii 6 rânduri „Nu face parte…” |
| S6 grupuri de 3 | 3 grupuri la 83 (egal pe toate Reasons) | „Egal cu nr. 2 la fiecare parte” |
| S8 idee Delia + The Motans | 1 card, `score:66`, `ideaFormats` lipsește când `projectType` e dat | card plat + „Compatibilitatea grupului” |
| S9 Projects pentru Delia | 10 carduri-Project, `capacity.kind=projects` | §1.4 |
| S10/S11 project facts | `projectFacts{credits, via, lineups, archive}` | §1.5 |
| S12 pauză | `opportunities` gol, `query.unverified=[…]` | §1.7 |

Statistici pe 86 de carduri (10 Query-uri tipice, `tools/e-out-stats.txt`): **86/86** au ≥1 necunoscută (`?N`); **33/86** au risc, din care **31** `reach_gap`; **47/86** au „Onorariu necunoscut” (la Projects 10/10); locul 1 e **egal pe toate Reasons cu locul 2 în 5 din 10** căutări.

Refuz: `POST /api/ai/interpret` cu „cat costa inna” -> `{query:{… unverified:["cat costa inna"]}, warnings:[{code:"out_of_scope",params:{}}]}` (fără apel la model).

---

## 5. Layout și Glob

### 5.1 Cifre (cod + capturi)

`page.tsx:857`: `--thread: clamp(420px, 40vw, 640px)`; panoul de chat are `left-4`, lățime `thread - 1rem`; Globul ocupă restul (`left-(--thread)`).

| Lățime | Chat (panou) | Glob (zona) | Observații |
|---|---|---|---|
| 1920 | 624 px (32%) | 1280 px | plafon 640 |
| 1440 | 560 px (39%) / zonă 576 (40%) | 864 px (60%) | `inna-1440.png`; primul card pe 44% din înălțime |
| 1280 | 496 px | 768 px | logo cu text ascuns sub `xl` |
| 1024 | 404 px (39%) | 604 px | `h-inna-1024.png`: Header doar cu logo; select „Rezultat” tăiat („Persoa…”); chip-uri „+3”; sfera Globului ~420 px |
| < 1024 | 100% | pe cerere (buton) | §7 |

Părerea lui Alex („~35% / ~65%”) se confirmă: 40/60. La 1440 chat-ul are 560 px, suficient pentru un card; problema nu e lățimea, ci cât din ea e ocupat de metadate (§1.0).

### 5.2 Unde ajută Globul și unde e decor

Ajută (desenează o legătură concretă pe care textul o duplică, nu o înlocuiește):
- **Panoul de detalii**: „Cum sunt legați” e desenat și pe Glob (`d-inna-1440.png`: INNA – Eva Timush – DOMINO prin „SICKOTOY x INNA x ANT…” și „Unde ești acum”; `d-groups-1440.png`: legături prin Cătălin Bordea și Puya cu episoade de podcast). E exact cazul bun din predare §9 (Delia + The Motans).
- **Idee cu nume fixe**: cei doi sunt evidențiați cu legătură (`i-idea-1440.png`).
- **Grupuri**: cei trei, cu linii punctate către titlu (`s6-1440.png`).
- **Alegerea punctului de pornire** direct pe portret (`onSelect`).

Decor (nu spune nimic ce nu spune lista):
- **Liste factuale** (`s1-1440.png`) și **project facts** (`s10-1440.png`): Globul rămâne neschimbat, titlul „CĂUTARE · Listă factuală”/„Delia”; nicio persoană din listă nu e evidențiată.
- **Refuz** și **pauză**: niciun efect.
- **Liste clasate cu 10 rezultate**: sunt etichetate doar cele 3 afișate (`previewCount`), restul sunt puncte fără sens până nu apeși „Arată încă 7”.
- **Rangurile pe Glob**: „01 / 02 / 03” la grupuri sunt ranguri de grup și se repetă („01” pe trei persoane), iar la proiecte etichetele sunt tăiate cu „…” (`s9-1440.png`: „02 Fugiți de acasă · Sez…”).
- Redundanță: „INNA” apare în select-ul din Header, în titlul răspunsului, în chip „Pornind de la INNA” și în titlul Globului (în detalii și „Pentru INNA”).

### 5.3 Ce animații are Globul la căutare (din `globe-camera.ts`, `globe-draw.ts`, `Globe.tsx`)

| Moment | Ce se mișcă | Sursa |
|---|---|---|
| În repaus (Explore sau rezultat) | **nimic**: sfera stă pe loc. Verificat: două capturi la 8 s distanță (`e-capturi/rot-explore-t0.png`, `rot-explore.png`) au portretele la aceleași coordonate. Se mișcă doar mesh-ul `Backdrop` (ambiental). Cauza: rotația automată cere `state.decorative` (`globe-camera.ts:73`), iar pagina trimite `decorative={false}` (`page.tsx:868`) | `disc.md` cere rotire lentă în Explore; `ask.md` (Done means 9) cere Glob interactiv de la intrare: docurile se contrazic parțial, codul urmează `ask.md` |
| Cât lucrează modelul (în teste 4,9–7,7 s) | **nimic pe Glob**; răspunsul precedent rămâne pe loc; doar bara de progres din Composer (balaiul de 2,4 s, Globul punctat din butonul de trimitere, text rotativ `ask.progress/criteria/…`) | `Composer.tsx`, `ProgressLine`, `SendIcon` |
| Sosește răspunsul (~60 ms Engine) | 660 ms (`progress`, ease-out cubic): evantaiul punctat din titlu către portretele clasate, inele și etichete; `Backdrop` își schimbă culoarea în 700 ms; rândurile intră la 40 ms distanță; scorul primului card numără 0,6 s | `globe-camera.ts:82`, `RankedCards.tsx`, `ScoreMark.tsx` |
| Hover pe card/portret | lumina urmează rândul activ; Project-urile și participanții se aprind | `network()` în `globe-paths.ts` |
| Detalii deschise | restul se estompează (intensitate 0,1), legăturile căii se aprind cu gradient | `connectionEdges` |

Piese **existente și neîntrebuinținte în Ask**: `diveTo(depth, ids)` (camera se apropie de marker-ele numite), `glow` (legături Proiect→Talent aprinse din afară) și `named` (etichete forțate), folosite de pagina de landing (`LandingGlobe.tsx`, `landing-story.ts: DIVE_QUESTION`, `DIVE_CARD`). Ele sunt exact „animațiile legăturilor pe Glob în timpul căutărilor” din decizia §5.3, deja scrise, dar atașate la `LandingGlobe`, nu la `Globe`. Limită onestă: cât timp modelul n-a răspuns, aplicația nu știe ce caută omul (cunoaște doar Query-ul curent), deci o animație în așteptare e fie ambientală (decor, contra `design-system.md` regula 1 „Every effect carries information”), fie legată de ce se știe deja (Anchorul curent la o continuare: `glow` pe legăturile lui). Decizia aparține omului (întrebarea 3).

### 5.4 Modul confortabil: chat pe tot ecranul, Glob ca fundal în mișcare

Ce e deja gata: (a) `decorative` pe `Globe` (canvas `inert`, `aria-hidden`, rotire lentă) + `hero` + `.explore-mask` (masca întunecată de la intrare, `globals.css:285`); (b) `LandingGlobe`, un Glob fără controale, cu rotire limitată la 60 FPS (`ROTATION_INTERVAL`, `globe-camera.ts:16,52-58`); (c) foaia (`Panel`) pentru detalii de sub 1024 px; (d) `Backdrop` cu 3 niveluri adaptive de rezoluție a shader-ului (`meshPixels = [320_000, 60_000, 12_000]`).

Ce s-ar atinge:
1. `page.tsx` (1055 de linii): ramurile `isLg`/`mapOpen` (`:857-1055`), `--thread`, `detailInList` (detaliile ar trebui deschise în foaie, ca sub 1024), sloturile `anchorPreview`, `Welcome`, `SelectionActions`. Un comutator de mod ar însemna o a treia stare lângă `isLg`/`mapOpen`.
2. `Globe.tsx`: titlul/previzualizarea Anchor-ului, controalele de cameră, selectorul de rang, pastila „Detalii” sunt poziționate absolut pentru stanga-dreapta; într-un fundal ar fi dezactivate (ca la `decorative`), iar selecția de pe Glob (`onSelect/onPin/onOpen`) pierdută; rămâne select-ul din Header (tastatură, conform `design-system.md` regula 5).
3. `globe-camera.ts`/`globe-viewport.ts`: raza sferei e calculată după canvas; pe un canvas cât ecranul, sfera trebuie centrată în spatele coloanei sau mutată în lateral; marginile de etichete/portrete se recalculează.
4. `Header.tsx`: controalele din centru; în mod confortabil Anchor/Rezultat ar putea ieși din Header în Composer (altă modificare majoră).
5. Docs (`ask.md` Layout, `disc.md`, `design-system.md` Layout și Effects) și **o contradicție cu `design-system.md`**: „no bubbles, no avatars, no scrolling conversation. The answer is cards” + `AGENTS.md` regula 11 („No … chat bubbles. The answer to a question is cards, not text”). Un chat pe tot ecranul cere ori aprobarea omului pentru a schimba regula, ori păstrarea cardurilor ca răspuns (deci nu „încă un ChatGPT”). `ask.md` descrie deja o conversație derulabilă cu balonul întrebării (`Question`), deci docurile se contrazic deja; vezi E14.

Probleme de performanță și lizibilitate (din cod; **nu am măsurat FPS**, nu aveam browser cu profilare):
- `glass`/`glass-strong` = `backdrop-filter: blur(22px) saturate(140%)` (`globals.css:149,158`). Un panou de sticlă pe toată înălțimea, peste un Glob care se mișcă, obligă GPU-ul să refacă blur-ul pe fiecare cadru; azi panoul e 560×~830 px. Pe tot ecranul ar fi ~3× mai mult. Mitigare: coloana de chat fără blur, cu fundal solid 90–94% (`stage`) + `.explore-mask`.
- Trei straturi animate simultan: mesh `Backdrop` (WebGL), canvas 2D cu sute de portrete și un nor de puncte (`createShell`, densitate adaptivă), și blur-ul. Backdrop-ul are deja degradare adaptivă; canvasul are densitate adaptivă; dar blur-ul nu.
- Text pe fundal în mișcare: portretele luminoase și liniile aurii din mijlocul sferei (`explore-1440.png`) sunt la contrast mare; `design-system.md` regula 7 cere 4,5:1 măsurat pe cea mai luminoasă suprafață: o coloană centrală de 720 px peste Glob cere mască opacă (~85–90%), deci Globul devine aproape invizibil în spatele ei. Soluție: Globul decalat/redus (mare în lateral sau sus), nu centrat sub text.
- `prefers-reduced-motion` și tab ascuns: rotirea trebuie oprită (codul oprește deja sub `reduced`).
- Telefon: modul confortabil e deja soluția de acolo (chat pe tot ecranul); Globul ca fundal pe 375 px ar cădea sub același text.

Recomandare (cost mic, beneficiu mare): **faza 1**: în layout-ul actual, `decorative={false}` + rotire lentă în Explore și `glow`/`diveTo` în timpul așteptării (nu cer layout nou; ~0,5–1 zi). **Faza 2** (doar dacă omul vrea): mod confortabil ca o variantă `data-layout="focus"` a aceluiași `page.tsx` (coloană ~720 px, Glob în lateral/mărit, detalii în foaie), cu blur dezactivat.

---

## 6. Cardul minim

Principiu: cardul răspunde la „cine / de ce (în limbaj de om) / ce urmează”, 3–4 rânduri; restul e „Detalii”. Se scoate peste tot: „Locul 1” (poziția arată ordinea), „Versiunea datelor”, „Profil de punctaj”, „Obiectiv” (mutat în Filtre), chip-ul „Pornind de la X” când select-ul îl arată, chip-ul „Rezultat Persoane” (implicit), „Căutare din filtre”, „Filtre modificate”, „?N” pe card, `reach_gap`, onorariul când e „necunoscut”/valoare demo, „Egal cu X la fiecare parte”.

### 6.1 Listă clasată de persoane

**Varianta A, scorul rămâne, dar redus ca importanță** (agent B: varianta de reparare a scorului):
```
10 persoane pentru INNA                                  [Detalii se deschid la click pe rând]
  Nicole Cherry · Cântăreață · 306K urmăritori                                   84
  Același public ca INNA (2 din 4 tipuri) · legată de INNA prin Eva Timush
  [Alege] [Compară]
  DOMINO · Producător · 2K urmăritori                                           83
  ...
```
Reguli: scorul mic, în dreapta, fără bară și fără „2xl”; apare numai dacă cel puțin două scoruri diferă (altfel lista e „alfabetică/după urmăritori” cu nota „toate se potrivesc la fel”); „De ce” = **o frază** (cel mai bun Reason convertit în limbaj de om, fără „Avantaj/Punct forte”); riscul numai dacă e real (`recent_collaboration`, `over_budget`/brand cu date reale); disponibilitatea o singură dată la nivel de listă („Disponibilitatea nu e verificată: alege o perioadă”). În detalii rămân cele 8 Reasons doar cele aplicabile, bara, Persona.

**Varianta B, fără scor, cu argumente din credite** (agent B: recomandat):
```
10 persoane pentru INNA · ordonate după: piese în același gen, apoi colaborări muzicale
  Alina Eremia · Cântăreață · 510K urmăritori
  7 piese pop/dance, ultima în mar. 2026
  Producători comuni cu INNA: Marcel Botezan, SICKOTOY
  Pe același afiș cu INNA la Beach, Please! 2025 (nu e colaborare)
  [Detalii] [Alege] [Compară]
```
Reguli: 2–3 rânduri de fapte din `b-argumente.ts`, toate verificabile cu sursă; fără număr; „Ordonate după” o dată, deasupra listei; egalitățile reale se spun („același număr de apariții; ordonat după ultima”). Primul card nu mai e „mai mare” (se scoate `FirstCardSurface`, tilt-ul și `whyFirst`; rămâne evidențierea pe Glob). În detalii: toate creditele relevante, linia de metrou, Pitch, Persona. Se șterge din UI: `ScoreMark.tsx`, `compare.ts` (`whyFirst`, `edgeOf`), `card.whyScore/points/edge/strength/whyFirst*/equal`, `reason.*` din `sentences.ts`, `Comparison` în forma de tabel de puncte (devine „compară faptele”).

### 6.2 Celelalte tipuri (valabil în ambele variante; scorul apare numai la A și numai unde nu e redundant)

| Tip | Pe card (cine / de ce / ce urmează) | Trece în „Detalii” | Se scoate |
|---|---|---|---|
| **Listă factuală** | nume + tip + „N participări” + **cel mai relevant credit** (dată · proiect · rol, titlu curățat) + „Alege” ca bifă | toate creditele cu sursă, Divizia, reach | „Talente care îndeplinesc criteriile” (devine o frază), „Mod de căutare Listă factuală”, „Adaugă la selecție · X”, `history.recorded` repetat (o notă „i” unică), ordinea alfabetică (sortează după N, B10) |
| **Grupuri (2–3)** | membrii + o frază de legătură în cuvinte („Bordea–Micutzu au lucrat de 12 ori împreună; toți au serie proprie”) + „Detalii” | calea metrou per pereche, Reasons (A) / toate creditele (B), Persona | „Compatibilitate”/scor mare, „Egal cu nr. 2”, „Obiectiv”, rangul „01” repetat pe Glob |
| **Idee cu nume fixe** | „Videoclip · Delia + The Motans” + 1 rând de fapt („Au lucrat împreună: Rămâi, 2019”) + Pitch-ul **deschis direct** (se face deja cu AI) | blocul „Format ales automat” (3 paragrafe), „Cum a fost ales formatul?”, formatul alternativ (buton simplu „Vezi și ca piesă”), „Compatibilitatea grupului 66” | scorul 66 (B11), „Profil de punctaj · Muzică” |
| **Projects pentru un Talent** | titlul proiectului + „Show live · Propus” + „Ai putea fi: Artist principal” (sau „Nu are locuri listate”) + 1 motiv | scor/Reasons (A), profilul, locurile compatibile | „Profil de punctaj”, „De ce primul / față de {proiect}” (compară proiecte între ele, nu ajută), proiectele inventate din 2027 până nu sunt reale |
| **Project facts** | deja minim: dată, tip, titlu, rol, sursă | — | chip „Mod de căutare Piese”, „Căutare din filtre”, cele două paragrafe -> o notă „i” |
| **Refuz / clarificare** | un singur mesaj **în fir** (nu în zona de status): ce n-am înțeles, de ce, și 2–3 butoane cu cele mai apropiate întrebări („Cine a fost invitat la…”, „Pe ce piese apare Delia?”) ca la `Welcome` | — | exemplul fix și prefixul „Rezultatele sunt de la căutarea anterioară” (când există rezultate anterioare se spune „Rămân rezultatele de mai sus”) |
| **Pauză pe criterii neverificabile** | „Nu pot verifica «{text}»” + butonul „Elimină criteriul” (acum „Filtre”) + opțional „Arată rezultatele fără el” | explicația despre catalog | „Căutare suspendată”, chip „Date insuficiente” |

Antet comun (toate tipurile): **o singură frază** + maximum 2 chip-uri (numai ce a înțeles AI-ul și nu se vede în select, ca „Gen artistic Comedie”, „YouTube”), fără „+N” (folosește un rând care se poate desfăca, „Filtre aplicate”). Estimare: de la 9 elemente înainte de card la 2–3, primul card urcă de la ~44% la ~20% din înălțimea ecranului la 1440 și de la ~55% la ~25% la 375 px.

---

## 7. Telefon (375 px)

Capturi cu emulare mobilă (`inna-375.png`, `s1-375.png`, `s6-375.png` (skeleton: dev server încărcat de capturi paralele), `explore-375.png`, `g-map-375.png`, `d-inna-375.png`, `f-filters-375.png`). **Fără overflow orizontal** (`scrollWidth = clientWidth = 375` în toate); butoanele au ținte ≥44 px.

- **Chat**: coloană întreagă; antet 62 px + titlu panou 56 px + Composer cu indiciu ~130 px lasă ~560 px din 812 pentru conținut. Titlul, „Versiunea datelor”, „Profil de punctaj”, chip-urile și „Obiectiv” ocupă ~320 px înainte de primul card; **la prima vedere nu se vede niciun rezultat complet** (primul card începe la ~55% și e tăiat de Composer; „Detalii” e sub pliu). Pe `s1-375.png` „Talente care îndeplinesc criteriile · 10” ia 2 rânduri, apoi un singur chip „+2”.
- **Controale de căutare**: la sub 768 px Anchor, tipul de rezultat și „Filtre” sunt ascunse în spatele butonului „Căutare” din Header (`Header.tsx:compact`, `max-md:hidden` când e închis), iar AI/Local/LLM/limba în spatele meniului burger. Un om nou nu vede cum schimbă punctul de pornire.
- **Glob**: ascuns implicit; buton cu iconiță în antetul chat-ului („Explorează globul” doar în Explore, apoi doar iconiță, `sr-only`). Deschis (`g-map-375.png`) sfera are ~250 px, controalele de zoom sus-stânga, pastila „Detalii” jos; chat-ul și Composer-ul sunt ascunse. Etichetele „01/02/03” se citesc. Selectarea unui portret întoarce în chat cu Anchor-ul schimbat.
- **Carduri**: lățime completă, fără orizontal. Cardul 1 ia ~340 px (titlu 2 rânduri, reach/onorariu pe două rânduri, „De ce primul” cu 2 rânduri, riscul pe 2 rânduri, „?1”, „Detalii”); un singur card umple ecranul.
- **Panoul de filtre**: foaie întreagă; arată doar „Mod de căutare”, „Condiții”, „Profil de punctaj”, „Legături” înainte de „Perioadă” (`f-filters-375.png`): primele 3 sunt jargon (§2), iar „Perioadă”, singurul utilizat des, e sub pliu. Butoanele „Resetează/Aplică” sunt fixate jos.
- **Panoul de detalii**: foaie întreagă cu ‹ › 1/3 și ✕ sus; blocurile în ordinea de la desktop; linia de metrou se citește bine la 375 px, dar „De ce acest scor” începe pe al doilea ecran și 6 din 8 rânduri sunt „Nu face parte din această întrebare” la căutările fără Anchor.
- Efectul de înclinare al primului card e dezactivat pe touch (corect, `ask.md`).
- Nu am verificat: tastatura virtuală peste Composer, gesturile pe Glob (pinch), scrollul interior în foaie, 320 px.

---

## 8. Probleme (format brief)

### E1. Răspunsul e îngropat sub metadate
- Simptom: 9 elemente de text înainte de primul rezultat; la 1440 primul card începe la ~44% din înălțime, la 375 px la ~55% și „Detalii” e sub pliu.
- Cauză: `page.tsx:703-788` afișează tot ce produce Query-ul: titlu, `results.dataVersion`, `history.resolved`, preferință, note de capacitate/ascunși, rând de chip-uri (inclusiv cele implicite: „Rezultat Persoane”), `<details>` „Obiectiv”.
- Dovadă: `e-capturi/inna-1440.png`, `inna-375.png`; `page.tsx:709-722,738-773`.
- Cât de des: la fiecare răspuns.
- Direcția de reparare: antet = o frază + ≤2 chip-uri (§6.2); versiunea, profilul și „Obiectiv” ies din fir.
- Ce cod se poate șterge sau simplifica: blocul `<details>` + `dockRow` (`page.tsx:639-652,770-773`), `history.resolved`/`resolveProfile` din pagină, chip-urile implicite din `query-chips.ts:103-104`.
- Legătură cu C1–C4: **confirmă C4**.

### E2. Jargon intern în text vizibil (inventar în §2)
- Simptom: „Talente ordonate”, „Profil de punctaj”, „Mod de căutare”, „Din casă”, „Poziția 1 · Talent”, „Obiectiv”, „Pornind de la”, „Gen” (4 sensuri), „Persona”, „Nu se știe”, „oportunitate”.
- Cauză: etichetele sunt termenii din `glossary.md`/`query-spec.md` puși direct în `messages/ro.json`; `i18n.md` cere „People” pentru Talent, dar `history.people/total/filteredPeople` (RO și EN) și `chat.counts` spun „Talente/Talents”.
- Dovadă: `messages/ro.json` (chei din §2); `i18n.md` „Words the interface must use”; script paritate: 731/731 chei, 0 lipsă.
- Cât de des: pe fiecare ecran.
- Direcția de reparare: tabelul din §2 (chei exacte); un test care interzice `Talent` în valorile vizibile (excepții: `filters.talentId` etc.).
- Ce cod se poate șterge sau simplifica: nimic (doar valori).
- Legătură cu C1–C4: **confirmă C4**.

### E3. Zgomot repetat pe fiecare card (generat de Engine, afișat fără filtru)
- Simptom: „?1” pe fiecare card, „Diferență mare de reach” pe 3 din 4 riscuri, „Onorariu necunoscut” pe jumătate din carduri, „Egal cu X la fiecare parte: ordinea lor nu contează” în jumătate din căutări.
- Cauză: `CheckLine`/`FirstCard` afișează `risks[]`/`unknowns[]` ca atare; `availability_not_checked` se adaugă oricărui Query fără perioadă; `reach_gap` e declanșat de reach-ul variabil al catalogului (B6); onorariile sunt valori demo (predare §5.2); `whyFirst` ajunge la `equal` când scorurile coincid (B1).
- Dovadă: `tools/e-out-stats.txt`: 86/86 `?N`, 31/33 riscuri `reach_gap`, 47/86 fără onorariu, 5/10 `equal`.
- Cât de des: structural.
- Direcția de reparare: scoase de pe card (§6); disponibilitatea o dată la nivel de listă; riscul numai cu `recent_collaboration`/date reale.
- Ce cod se poate șterge sau simplifica: `CheckLine` (devine un singur risc real), `ResultRow`/`OpportunityCard` mai scurte, `compare.ts` (`whyFirst`, `edgeOf`), `card.moreRisks`, `card.unknownCount`.
- Legătură cu C1–C4: **confirmă C3 și C4** (e aceeași cauză ca B1/B6).

### E4. Aceeași informație de 4–5 ori
- Simptom: „INNA” în select-ul din Header, în chip „Pornind de la INNA”, în titlul răspunsului, în titlul Globului, în „Pentru INNA” din detalii; „Rezultat Persoane” în control și în chip; scorul în card și în detalii și în bara de selecție.
- Cauză: fiecare componentă își afișează propriul rezumat al Query-ului (`chipsFor`, `Globe` `title`, `anchorName`).
- Dovadă: `inna-1440.png`.
- Direcția de reparare: o singură afișare a Anchor-ului (select) + titlul răspunsului; chip-urile doar pentru ce **nu** e deja vizibil.
- Ce cod se poate șterge sau simplifica: ramura `anchor` din `chipsFor`, titlul Globului pentru Anchor.
- Legătură cu C1–C4: confirmă C4.

### E5. Refuzul nu face parte din conversație
- Simptom: după un refuz nu apare balonul întrebării, nici un răspuns în fir; mesajul stă într-o zonă mică de status lipită de Composer; întrebarea rămâne în casetă; nu are acțiuni; „Rezultatele sunt de la căutarea anterioară” apare chiar și când nu mai e nimic de legat.
- Cauză: `page.tsx:456-458` pentru `out_of_scope` face doar `setAsk({status:"idle", warnings})` fără `chat.begin`; `askStatus` e randat în `Composer` `status` (`page.tsx:988`, `Composer.tsx` `role="status"` `max-h-[20dvh]`); `useConversation.ts:47` golește draft-ul doar la `begin`.
- Dovadă: `page.tsx:456-458,659-670,987-988`; `curl POST /api/ai/interpret "cat costa inna"` -> `warnings:[{"code":"out_of_scope"}]`.
- Cât de des: la orice refuz (a-intelegere.md A14: mesajul și exemplul sunt greșite și ele).
- Direcția de reparare: refuzul ca tură în fir, cu motivul și 2–3 întrebări care merg (butoane), reutilizând `Welcome`.
- Ce cod se poate șterge sau simplifica: zona `status` din Composer (rămân doar erori de rețea), `chat.notify` pentru refuzuri.
- Legătură cu C1–C4: **confirmă C2**.

### E6. Deschiderea detaliilor fixează cardul și arată „Exclude”/„Schimbă un membru”
- Simptom: după „Detalii” apare lipită jos „✓ DOMINO · Exclude · ✕” fără ca omul să fi ales ceva.
- Cauză: `openDetail` apelează `setPinnedId(id)` și `selectTurn({pinned:id})` (`page.tsx:265-267`), iar `context` (`SelectionActions`) apare când `pinned` e setat (`page.tsx:823`).
- Dovadă: `d-inna-1440.png`, `d-groups-1440.png`.
- Direcția de reparare: separă „deschis” de „ales”; „Alege” rămâne gestul explicit.
- Ce cod se poate șterge sau simplifica: o stare (`pinnedId` folosit și ca „deschis”).
- Legătură cu C1–C4: **confirmă C1** (selecția e singura memorie a ecranului pentru continuări, deci trebuie să fie explicită).

### E7. Globul nu se mișcă în Ask și nu spune nimic cât lucrează modelul
- Simptom: Globul e static; 5–8 s de așteptare (`out-sectiunea6.txt`: 4,9 s și 7,7 s pentru Interpret) fără nicio animație pe Glob; animațiile de legături există doar pe landing.
- Cauză: `decorative={false}` (`page.tsx:868`) dezactivează rotirea (`globe-camera.ts:73`); `Globe` nu primește `glow`/`diveTo`/`named`, care există la `LandingGlobe`; răspunsul vechi rămâne pe Glob până sosește cel nou.
- Dovadă: `rot-explore-t0.png` vs `rot-explore.png` (8 s distanță, identice ca poziții); `LandingGlobe.tsx`, `landing-story.ts:59-60`.
- Direcția de reparare: §5.3 și §5.4 (faza 1).
- Ce cod se poate șterge sau simplifica: nimic; se reutilizează.
- Legătură cu C1–C4: nou (decizia §5.3 din predare).

### E8. Etichetele de rang de pe Glob nu corespund cu ce se citește pe card
- Simptom: la grupuri „01” apare pe trei oameni; la proiecte numele sunt tăiate cu „…”; la liste de 10 sunt etichetate doar primele 3.
- Cauză: rangul e al grupului (`disc.md`: „A Talent in several groups uses the active rank”); afișarea e limitată de `previewCount`.
- Dovadă: `s6-1440.png`, `s9-1440.png`.
- Direcția de reparare: pe Glob, numele membrilor fără număr la grupuri, sau numerotare „A/B/C” per membru; titluri complete în tooltip.
- Legătură cu C1–C4: confirmă C4.

### E9. Telefonul: primul rezultat sub pliu, filtre invizibile, Glob ascuns
- Simptom, dovadă: §7.
- Cauză: aceeași ca E1 + controalele de căutare ascunse sub 768 px (`Header.tsx compact`).
- Direcția de reparare: cardul minim (§6) rezolvă cea mai mare parte; „Căutare” -> „Pornește de la…”; butonul de Glob rămâne.
- Legătură cu C1–C4: confirmă C4.

### E10. Panoul de detalii: 10 blocuri, rânduri goale și un Pitch cu ~9 controale
- Simptom: 6 din 8 Reasons sunt „Nu face parte din această întrebare” la căutările fără Anchor; „Persona”/„Nu se știe”; Pitch cu 3 butoane, 1 câmp, chip-uri „Păstrează…”, „Șterge tot”, „Păstrează indicația…” și 3 note.
- Cauză: `CardDetail.tsx:339-341` iterează toate cele 8 Reasons indiferent de `applicable`; `PitchRequests.tsx` afișează totul în același loc.
- Dovadă: `d-inna-375.png`, `CardDetail.tsx`, `PitchRequests.tsx`.
- Direcția de reparare: ascunde Reasons neaplicabile (varianta A) sau elimină blocul (B); Pitch: text + 3 butoane + câmp; notele din `pitchConstraints.*` într-un „i”.
- Legătură cu C1–C4: confirmă C4.

### E11. Contorul de participări nu corespunde dovezii arătate pe rândul factual
- Simptom: „Participări documentate · 2” cu un singur credit pe rând (Adrian Elicopter).
- Cauză: `Evidence compact` afișează doar `credits[0]` (`FactList.tsx`); contorul e `credits.length`.
- Dovadă: `s1-1440.png`; legat de B10 (ordinea) din `b-clasament.md`.
- Direcția de reparare: pe rând, cel mai recent credit + „+1 alt credit” care se desface.
- Legătură cu C1–C4: confirmă C4.

### E12. Ideea cu nume fixe: 25 de rânduri de „format” înaintea cardului
- Simptom: `i-idea-1440.png`; dovezile formatului alternativ stau sub butonul „Încearcă alt format” și par ale formatului ales; „66 Compatibilitatea grupului” nu înseamnă nimic (B11).
- Cauză: `IdeaFormats.tsx` pune în fir `FormatEvidence` pentru ambele formate + regula.
- Direcția de reparare: §6.2 (card = idee + 1 fapt; formatul în detalii).
- Legătură cu C1–C4: confirmă C4 și C3.

### E13. Documentația cere pagini care nu există și ecrane contradictorii
- `pages.md`, `card-detail.md` („Each name links to its page”): în `src/app` nu există `talents/`, `projects/`, `brands/` (`/talents/tal_inna` -> **404**); niciun link `/talents` în `src/`. Doar proiectele din detalii duc la `/app?anchorType=project&anchorId=…`.
- `/api/talents/tal_inna` răspunde 200; previzualizarea Anchor-ului o folosește.
- Direcția: decizie pentru om (întrebarea 6); agentul F să confirme dacă paginile au fost scoase intenționat.

### E14. Contradicții între docs care afectează interfața (regula `AGENTS.md`: „two docs disagree = stop and tell the human”)
1. `design-system.md` „Never”: „Chat bubbles”, „Development status in the interface (data source, version links)” și Layout: „no bubbles, no avatars, no scrolling conversation” **vs** `ask.md`: conversație derulabilă cu întrebarea afișată (`Question` e un balon) și „then ‘Data version {n}’” în linia răspunsului.
2. `disc.md` „decorative … keep the catalogue … turning slowly” în Explore **vs** `ask.md` „The Globe is interactive from entry” (codul = interactiv, fără rotire).
3. `ask.md` „Card … Points per Reason … only in the detail panel” **vs** `Comparison` (`SelectionActions.tsx`), care arată „{points} / {maxPoints}” în fereastra de comparare.
- Nu am ales între ele; vezi întrebarea 1.

---

## Ce merge și trebuie păstrat

- **Project facts** (`s10-1440.png`): dată, tip, titlu, rol, sursă, fără scor; cea mai curată vedere (`ProjectFactList.tsx`).
- **Linia de metrou „Cum sunt legați” + Globul care desenează aceeași cale** (`d-inna-1440.png`, `d-groups-1440.png`): singurul loc unde Globul și textul spun același lucru verificabil.
- **Layout-ul de 40/60 la 1440 și 1024** și fără overflow orizontal la 375 px (`scrollWidth = clientWidth`); foaia completă pentru detalii și filtre pe telefon.
- **Paritatea RO/EN** a mesajelor (731/731 chei, placeholder-e identice) și testul care o apără.
- **`/api/opportunities` rapid** (51–116 ms după prima cerere, 0,8–21 KB) și răspunsul tipat cu `Answer`: interfața nu face calcule, doar prezintă.
- **Conversația cu selecție explicită** (`conversation-state.ts`, „Alege/Compară/Schimbă un membru”) și verificarea de versiune/ordine înainte de utilizare (`verified()` în `page.tsx:383-400`).
- **Animațiile deja scrise** pentru landing (`diveTo`, `glow`, `named`) și degradarea adaptivă a `Backdrop`-ului.
- **Previzualizarea Anchor-ului** (tip, Divizie, reach, deschidere pe hover) și titlul fix de pe Glob.

## Întrebări pentru om

1. **Regula „fără bule, fără conversație derulabilă” (`design-system.md`, `AGENTS.md` regula 11) vs conversația din `ask.md` și modul confortabil.** Cum o rezolvăm? Recomandare: păstrăm conversația (există și funcționează), scriem în docs că răspunsul rămâne carduri și că întrebarea omului apare ca text simplu, nu ca balon; modul confortabil e o variantă de layout, nu un alt produs. Blochează: orice mod confortabil.
2. **„Versiunea datelor” pe ecran: `ask.md` o cere, `design-system.md` o interzice.** Recomandare: scoasă din fir; „Date actualizate la {data}” discret în subsol sau în „Detalii”. Se hotărăște înainte de plan-frontend.
3. **Animații pe Glob în timpul căutării: ambientale (rotire lentă + legături care pulsează) sau doar legate de ce se știe?** Contra regulii 1 din `design-system.md` (efect = informație). Recomandare: rotire lentă în Explore (decizia deja luată în predare §5.3) + `glow`/`diveTo` doar la continuări, când Anchor-ul e cunoscut; la întrebări noi, doar progres în Composer.
4. **Scorul: varianta A (scor mic) sau B (argumente)?** E decizia lui B; din interfață, B șterge `ScoreMark.tsx`, `compare.ts`, ~20 de chei i18n și 4 componente și scurtează cardul de la 15 la 4 elemente. Recomandare: B (de acord cu `b-clasament.md`). Dacă rămâne A, cardul din §6.1.
5. **Modul confortabil: faza 1 (rotire + animații în layout-ul actual) sau direct faza 2 (chat pe tot ecranul)?** Recomandare: faza 1 mai întâi; faza 2 numai după răspunsul la întrebarea 1 și după o măsurare de FPS pe Mac-ul/laptopul de prezentare (nu am putut măsura).
6. **Paginile `/talents/{id}`, `/projects/{id}`, `/brands/{id}` din `pages.md`: există? Azi dau 404.** Dacă au fost scoase, actualizăm `pages.md` și `card-detail.md` („Each name links to its page”); dacă nu, intră în plan. Recomandare: nu le construim acum (e în afara scopului, predare §10); numele din card duc la Ask cu acel Anchor.
7. **Etichetele noi (§2) sunt o propunere.** Cine le aprobă? În special „Gen artistic”/„Gen (persoană)” și „Din echipa Global”: recomandare să le valideze cineva din afara echipei înainte de implementare.
8. **Ce rămâne în Header pe ecran:** AI Switch, Local/LLM și RO/EN sunt operare internă. Recomandare: în prezentare, ascunse (cu un parametru de URL sau mod „demo”) ca să rămână doar „Pornește de la… / Arată… / Filtre”. Se hotărăște împreună cu agentul F (model în demo).

## Ce n-am apucat

- **FPS/performanță**: nu am măsurat cadre pe Glob, blur sau shader (Claude in Chrome era deconectat; CDP fără trace). Afirmațiile din §5.4 despre cost sunt din cod, nu din măsurători.
- **Capturi cu Pitch real, cu AI pornit** (ar fi cerut apel la model/`pregatire`-ul Mac-ului): am folosit `aiOn:false` pentru detalii; blocul Pitch e analizat doar din cod (`PitchRequests.tsx`, `PitchContent.tsx`).
- **Capturi pentru refuz, pauză, listă goală, Comparison, Panoul de preview al Anchor-ului pe hover, Edit**: descrise din cod (§1.7, §3); `S12` (pauză) apelat pe API, nu pozat. `s6-375.png` e un skeleton (dev server încărcat de capturile în paralel).
- **Telefon**: tastatura virtuală, pinch pe Glob, 320 px, orientare peisaj; breakpoint-urile 768–1023 px (o coloană cu Glob pe cerere) nu au fost pozate.
- **Verificarea contrastului** (regula 7) pe fundalul Globului în modul confortabil; accesibilitate cu cititor de ecran (am citit doar `aria-label`-urile din cod).
- **Teste care apără textele**: nu am inventariat testele care verifică propoziții (zona F); `FactList.test.ts`, `Positions.test.ts`, `compare.test.ts` ar trebui rescrise odată cu cardul.
- Brief §4.9 (corectat de coordonator: seed și Neon au același conținut): nu mă privește, nu am folosit `--data seed`.
