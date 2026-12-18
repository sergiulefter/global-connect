# F. Operare și fiabilitate

Agent F, 18–19 dec. 2026, `main` la `f772257`, date Neon v8. Ieșiri brute și scripturi: `pregatire/explorare/tools/f-*` și `out-f-*`.
Model local (Mac) rulat doar cald. Alți agenți au folosit același Mac în paralel, deci timpii pot include coadă. Nimic scris în Store, nimic modificat în afara `pregatire/explorare/`.
Simulările de căderi folosesc doar servere false pe localhost (`tools/f-fail.ts`) și un `DATABASE_URL` greșit (`tools/f-store-down.ts`).

## Rezumat în 8 rânduri

1. Demo-ul depinde de un lanț fără redundanță: Mac Studio acasă -> Tailscale Funnel -> workeri MLX. Nu există niciun indicator în interfață că modelul e cald sau căzut: clientul ignoră răspunsul la `/api/ai/prepare` (`src/app/app/layout.tsx:18-25`) și nu apelează niciodată `/api/ai/status`.
2. `.env.local` (laptopul) nu are `LOCAL_MODEL_MANAGER=true`: pe laptop nu există pregătire, nici reînnoire, nici așteptare controlată. Prima întrebare după idle e un apel rece de 70–80 s sub un timeout de 90 s (F1, F6-R1).
3. Hosted nu e pregătit: proxy-ul local `127.0.0.1:8787` (Sonnet prin CLI, „10–50 s” după comentariul din `.env.local`) e doar pentru teste, iar `HOSTED_ACCESS_PASSWORD` lipsește din `.env.local` (hosted blocat local). Nu există nicio măsurătoare a vreunui model hosted pe cele 3 job-uri (F1, F2).
4. Latență: tură cu un singur apel la model, mediană 5,1 s (p90 6,9 s); cu retry 11,0 s; 20% din turele cu model au retry, 6,7% se termină cu `ai_invalid_output` după 5–25 s. Ținta din `demo-script.md` (Interpret sub 4 s) e depășită la 68 din 90 de ture (F2).
5. Erori: omul vede mesaje scurte și poate continua (filtrele merg), dar „Store căzut” și „răspuns HTML 200 de la gateway” dau mesaje greșite (`internal`, `ai_invalid_output`), iar așteptarea maximă e nelimitată în practică (~7 min în cel mai rău caz) fără nicio anulare în client (F3).
6. Teste: `npm test` 1.484/1.484, dar `typecheck` și `lint` pică în lucrul din working tree DOAR din cauza scripturilor agenților din `pregatire/explorare/tools/` (tsconfig le include). Din 344 de teste Interpret, 136 (40%) sunt reguli regex fără model și 108 (31%) scriptează răspunsul modelului: ~71% sunt legate de formulări (F5).
7. Docs învechite: `risks.md`, `models.md` („Before leaving home”, „At the venue”) și `demo-script.md` sunt scrise pentru evenimentul din 12–13 dec.; „cache-ul de Pitch din memoria serverului” nu se aplică pe Workers (F4).
8. Complexitate: 17 fișiere non-test peste 200 de linii; `src/app/app/page.tsx` 1.055; `shared/api.ts` importat de 60 de fișiere, `shared/query.ts` de 58 (F7).

## 1. Accesul la model în demo

### Drumul complet (din `docs/05-ops/models.md` și cod)

Browser -> aplicația (Cloudflare Worker `globalconnect`, sau laptop cu `dev:cloud`) -> `POST {LOCAL_BASE_URL}/chat/completions` (aceeași adresă `LOCAL_BASE_URL (Funnel)` pentru ambele modele, `.env.local:12-14`) -> Tailscale Funnel (rutează după ID-ul modelului) -> manager launchd pe Mac -> worker MLX (31B pentru Interpret, 26B pentru Pitch și Extract). Toate trec prin `src/server/ai/modelClient.ts`, un singur fișier.

### Puncte unice de cădere și ce vede omul

Timpii „simulat” vin din `tools/f-fail.ts` (server fals local; `out-f-fail.txt`). Timpii „docs” sunt din `models.md`. „Neverificat” = nu am acces la Mac sau la Cloudflare.

| Cădere | Ce se întâmplă | Ce vede omul | Cât așteaptă |
|---|---|---|---|
| Mac oprit, fără curent, fără internet acasă, Funnel căzut | Conexiune refuzată sau status non-2xx -> `ai_unreachable` (HTTP 502) | „Modelul AI nu răspunde. Poți folosi filtrele.” (`messages/ro.json:129`) | Imediat: 37 ms (port închis), 17 ms (502) simulat. Dacă Funnel nu răspunde deloc (drop de pachete), așteaptă tot timeout-ul (neverificat) |
| Tailscale pe Mac deconectat, DNS | La fel, dar poate fi `ai_timeout` | „Modelul AI a răspuns prea greu...” (`ro.json:131`) | Până la `AI_TIMEOUT_MS` (90 s pe laptop; în producție necunoscut, secret Worker) |
| Gateway întoarce 200 cu HTML (pagină de login/eroare Funnel) | Nu e „non-2xx”: se încearcă parsarea, 2 apeluri, `ai_invalid_output` | „Modelul AI a dat un răspuns care nu poate fi folosit.” (mesaj greșit: problema e rețeaua) | Imediat, simulat (caz D). `modelStatus` tratează același caz ca „unreachable”, `callModel` nu |
| Worker oprit la idle (30 min Interpret, 20 min Pitch/Extract), managed ON | `202 {"state":"preparing"}`, clientul face poll la 2,5 s până la 4 min (`modelClient.ts:163-171`) | Doar linia de progres; nicio explicație | Cald din SSD: 9–14 s (docs); rebuild complet 70–80 s (docs) |
| Worker oprit la idle, managed OFF (cazul `.env.local`) | Cererea așteaptă pregătirea în același apel | Linia de progres | 70–80 s (docs) sub timeout 90 s: trece la limită; peste 90 s -> `ai_timeout` |
| Miezul nopții (data din prompt se schimbă) | Prefixul rămâne pe SSD, se procesează doar secțiunea de dată (~192 de tokeni) | Prima cerere după miezul nopții fără tab deschis așteaptă pregătirea | Măsurat azi (19 dec., 00:20, după schimbarea datei): `--prepare` a durat ~32 s (3 x `preparing`, apoi `ready`). Mai puțin decât rebuild-ul complet de 70–80 s, deci probabil SSD + data; fără acces la logurile Mac-ului nu pot confirma „GC SSD restored”. Un tab deschis pe `/app` reîncălzește singur în ≤60 s |
| Evacuarea prefixului din cache (3 sloturi Interpret, fără namespace pe branch-uri; `models.md`) | Cineva care testează alt prompt/branch pe același Mac poate scoate prefixul din RAM; SSD rămâne | La fel ca „worker oprit”, dar fără ca Mac-ul să fie oprit | 9–14 s dacă restaurarea din SSD merge, 70–80 s altfel |
| Se aprobă o Proposal care schimbă listele din prompt (Talent/Project nou) | Prefix nou = versiune nouă Interpret; primul request o construiește | Cerere lentă după aprobare | Până la 70–80 s fără SSD pentru versiunea nouă (docs); aprobarea „Drăcea indisponibil” din demo nu schimbă listele |
| Mac-ul se repornește singur (update macOS) | Workerii dispar, managerul pornește la boot (launchd, după docs) | La fel ca „worker oprit” | Neverificat: nu am văzut setarea de pornire automată sau de login |
| Store (Neon) nu răspunde | `readStore` aruncă înainte de model; ruta Interpret prinde ca `internal` | „Ceva n-a mers. Încearcă din nou.” (`ro.json:132`), nu „modelul” | Imediat dacă refuză conexiunea (59 ms simulat, `out-f-store-down.txt`). `new Pool({connectionString, maxUses})` nu are `connectionTimeoutMillis` (`src/server/db/client.ts:25`): dacă Neon nu răspunde deloc, cererea poate sta nelimitat (neverificat) |

Constatare: pe calea de eroare a lui `submitQuestion` (`page.tsx:465-467`) nu se șterge `chat.draft` (ștergerile sunt la `:359`, `:422`, `:439`, în alte căi), deci textul probabil rămâne în Composer; „Poți folosi filtrele” e adevărat (Manual Mode). Nu verificat în browser (zona agentului E).

### Ce variantă hosted există

- Cod: `HOSTED_BASE_URL`, `HOSTED_MODEL`, `HOSTED_API_KEY`, `HOSTED_ACCESS_PASSWORD`. Un singur model pentru toate cele 3 job-uri; se omite `temperature` (`modelClient.ts:155`). Alegerea se face în Header (parolă, cookie semnat HttpOnly, 8 h, `providerSession.ts`); browserele noi pornesc mereu pe Local. Parola lipsă = `hosted_disabled` 503 („Accesul la modelul extern nu este configurat”).
- Local (laptop) azi: `HOSTED_BASE_URL=http://127.0.0.1:8787/v1`, `HOSTED_MODEL=sonnet`, comentariu „Sonnet prin proxy-ul local (...claude-pitch-proxy), doar pentru teste” și „10-50 s” pe apel (`.env.local:18-26`). Proxy-ul e oprit. `HOSTED_ACCESS_PASSWORD` nu e setat în `.env.local`: hosted e blocat în dev.
- Producție (Worker `globalconnect`): secretele nu se văd din repo. Nu știu dacă hosted e configurat acolo (neverificat).
- Nu există nicio înregistrare că vreun model hosted a trecut exemplele din `ai.md` (Done means #1) sau Pitch în română: tabelul „Record the results” din `models.md:287` e gol. Complet gol și „Done means” (`models.md:318`: „demo script passed once on each of local and hosted”).

### Ce ar trebui pregătit ca rezervă pentru demo

Ordonat după valoare/cost (decizia pe care o ia omul e în „Întrebări”):
1. **Un provider hosted real** (nu proxy-ul Claude-CLI) cu `HOSTED_*` + `HOSTED_ACCESS_PASSWORD` ca secret Worker + rate limit la edge (`models.md`), și o rulare unică a scenariilor de demo pe el (nu benchmark): `npm run test:catalogue -- --live --suite=scenarios --provider=hosted` (necesită `EVAL_HOSTED_PASSWORD`; documentat în `models.md`). Promptul Interpret e ~52.500 de caractere (~19.5k tokeni după `models.md`); contează dacă providerul are prompt caching, altfel fiecare întrebare retrimite tot.
2. **Verificare pe loc, cu 30 de minute înainte**: `npm run ai:check` pe aceeași mașină și setări (cere ambele modele accesibile, 120 s pentru prima pregătire) + `POST /api/ai/prepare` pentru `/app` și `/app/edit`, așteptat `ready` (deschide din nou după miezul nopții dacă demo-ul e a doua zi).
3. **Ultimul strat fără model**: AI Switch oprit = Manual Mode (filtre, fapte, Edit). Pentru Pitch pregătit, nu există cache partajat între cereri pe Workers (vezi F4-6). Înregistrare video a scenariilor (risc 6 din `risks.md`).
4. **Laptopul de demo cu `LOCAL_MODEL_MANAGER=true`** în `.env.local` dacă se rulează de pe laptop (acum lipsește).
5. **Mac**: sleep dezactivat, pornire automată după repornire, cineva acasă sau acces la distanță. Nu pot verifica din repo.

## 2. Latența

Surse: `tools/f-latenta.py` peste 6 ieșiri `trace.ts` ale agentului A și ale Fazei 0 (135 de ture, `out-f-latenta.txt`), `c-out-*.txt` (Pitch), `models.md` (docs) și 2 rulări proprii. Concurență: alți agenți foloseau Mac-ul în aceleași ferestre, deci cifrele pot fi umflate. Eșantionul lui A e ostil (întrebări greu de înțeles), deci probabil supraestimează retry-urile față de demo.

### Timp real per tură (Interpret, 31B, cald)

| Tip de tură | n | min | mediană | p90 | max |
|---|---:|---:|---:|---:|---:|
| Fără model (regex, înainte de model) | 30 cu timp | 1 ms | 2 ms | 5 ms | 27 ms |
| Un apel la model | 72 | 1,0 s | 5,1 s | 6,9 s | 10,4 s |
| Două apeluri (retry de validare) | 18 | 4,6 s | 11,0 s | 15,6 s | 25,2 s |
| Orice tură cu model | 90 | 1,0 s | 5,4 s | 11,7 s | 25,2 s |

- Durata unui apel depinde de lungimea JSON-ului generat (1,8 s pentru `{"projectType":"brand_campaign"}`, 8,9 s pentru un Query de facts cu toate rolurile), nu de promptul de ~19.5k tokeni, care e cald.
- Retry: 18 din 90 de ture cu model (20%). Primul apel respins durează mediană 6,3 s, adică 21% din tot timpul turelor cu model e muncă aruncată. 12 din 18 retry-uri reușesc; **6 din 90 (6,7%) se termină cu `ai_invalid_output`** după 5,5–25,2 s (mediană ~13 s): omul așteaptă și primește eroare. Exemple: „ce au facut impreuna INNA si Alex Velea” (14,1 s), „fără cântat” (12,8 s), „Caut trei invitați pentru BigBro Podcast, unul să fie cântăreț...” (25,2 s).
- Peste ținta din `demo-script.md` (Interpret sub 4 s): 68 din 90 de ture cu model. Peste 6 s: 33; peste 10 s: 13; peste 20 s: 1.
- Scenariile de demo, rulate cu promptul cald, 18 dec.: step 1 (Gluma, luna viitoare) 6,9 / 7,7 / 6,8 s; step 5 (trei oameni, divizii diferite) 5,6 s; „Brizzo Fizz” 3,6 s; „Testul Poligraf” 5,1 s; „Pe ce piese apare Delia?” 1 ms (regex). Rulat din nou la 19 dec. după schimbarea datei și `--prepare` (~32 s): step 1 în 7,9 s și 9,2 s (`out-f-demo-warm.txt`), mai lent, posibil din concurență. Nu există cache de răspuns implicit (`INTERPRET_RESPONSE_CACHE=false`): repetarea aceleiași întrebări plătește din nou tot timpul.
- Docs de comparat: `models.md` a măsurat 4,04 s mediană hot (16 dec.) și 4,19–4,31 s (17 dec., după reducerea cache-ului). Azi, în condiții de agenți paraleli, 5,1 s. Ținta „under 4 s” nu e garantată (docs spun și ei că nu e limită superioară).
- Pitch (26B, 18 rulări din `c-out-*.txt`): mediană 3,9 s, min 2,0 s, max 6,4 s, 0 retry. Prima deschidere 3,8–6,4 s, a doua (cache în procesul aplicației) 2,0–4,2 s: ținta „sub 6 s” e la limită pe cea mai lungă.
- Restul lanțului: `readStore` din Neon 522 ms la prima conexiune, ~37 ms cu pool cald; Engine pe Query-ul step 1 7–25 ms (`out-f-store-time.txt`, din laptop). Pe Workers fiecare cerere deschide conexiune nouă (`maxUses: 1`, `client.ts:25`), deci aproximativ 0,5 s în plus per cerere la Interpret, Opportunities și Pitch (estimare din măsurătoarea cu conexiune nouă, nu măsurată în Worker).
- O tură completă de utilizator = Interpret (5 s) + `POST /api/opportunities` (Store + Engine, sub 1 s) + Pitch automat la deschiderea cardului (`page.tsx:218`, ~4 s, în fundal). Prima vedere a rezultatelor: ~6–7 s pe drumul normal, ~12 s cu retry.

### Cât ar fi cu un model hosted (doar estimare, nu am rulat)

Din docs nu rezultă nicio cifră hosted. Singura dată locală e proxy-ul Claude-CLI: 10–50 s/apel (`.env.local`), nefolosibil pentru demo. Pentru un API hosted rapid cu aceeași ieșire JSON scurtă se poate presupune ordinul 2–5 s (extrapolare, nemăsurată); costul real e dimensiunea promptului (~19.5k tokeni de intrare la fiecare Interpret). Retry-urile de validare ar rămâne (sunt reguli ale aplicației, nu ale modelului: `excludeTalentIds`, `projectFacts` interzis etc.). Merită măsurat doar printr-o rulare de scenarii (`test:catalogue --live --suite=scenarios --provider=hosted`), nu benchmark (excluse în predare §10).

## 3. Ce se întâmplă la erori

Calea: `callModel` (`modelClient.ts`) -> `AiError(code)` -> rută (`src/app/api/ai/interpret/route.ts`: `AiError`/`InterpretRefusal` -> `failure(code)`, altceva -> `internal` 500) -> `post()` din `src/app/api-client.ts:19-24` -> `ApiError(code)` -> `ask.status = "error"` -> `<Notice kind="error">{t("errors.<code>")}</Notice>` (`page.tsx:655-658`, `Notice` la `:657`).

| Caz | Cod, HTTP | Mesaj văzut | Poate continua? |
|---|---|---|---|
| Model nu răspunde (refuz de conexiune, non-2xx) | `ai_unreachable` 502 | „Modelul AI nu răspunde. Poți folosi filtrele.” | Da: filtre, Manual Mode, AI Switch oprit. Nu există buton „încearcă din nou”, se retrimite din Composer |
| Timeout | `ai_timeout` 504 | „Modelul AI a răspuns prea greu. Încearcă din nou sau folosește filtrele.” | Da. Timeout-ul e **per apel**: nu se reîncearcă după timeout |
| JSON invalid de două ori | `ai_invalid_output` 502 | „Modelul AI a dat un răspuns care nu poate fi folosit. Încearcă din nou sau folosește filtrele.” | Da, dar aceeași întrebare reîncercată (temp. 0) dă probabil același rezultat |
| Store nu răspunde | `internal` 500 | „Ceva n-a mers. Încearcă din nou.” | Pagina Ask nu se încarcă fără `/api/meta` (`internal` și acolo) |
| Pitch eșuează | `ai_*` | Eroarea apare în cardul deschis (`page.tsx:223-224`), restul funcționează | Da |
| Pregătire eșuată | `ai_unreachable` | Nimic: `layout.tsx` ignoră rezultatul | Prima întrebare dezvăluie problema |

Simulat (`tools/f-fail.ts`, timeout 3 s): conexiune refuzată 37 ms; fără răspuns 3,0 s (`ai_timeout`, 1 apel); 502 17 ms; 200 + HTML -> `ai_invalid_output` (2 apeluri); JSON invalid de două ori -> `ai_invalid_output`; invalid o dată apoi valid -> OK (2 apeluri); 202 `preparing` + managed -> poll, apoi OK după 2,5 s.

### Probleme

### F-E1. Timeout-urile nu sunt coerente și nu există limită în client
- Simptom: omul poate vedea linia de progres minute în șir.
- Cauză: `AbortSignal.timeout(timeoutMs)` e **per apel** (`modelClient.ts:158`): invalid după ~90 s + retry -> până la ~180 s; peste asta, aștepatrea de pregătire managed (`deadline` 240 s, `:165`), deci teoretic ~7 minute. Clientul nu are `AbortController`/timeout (`api-client.ts:19`). Docs spun 30000 pe laptop (`models.md:129`), `.env.local:26` are 90000, default-ul din cod și `ai.md:21` e 20000, iar cererea rece măsurată e 71,8–78,6 s (`models.md`, 16 dec.): niciuna dintre valori nu e justificată față de cealaltă.
- Dovadă: `f-fail.ts` caz H (lent + invalid + valid: 5,0 s cu timeout 3 s); cod `modelClient.ts:158,165`.
- Cât de des: rar (doar când modelul e rece sau cade), dar exact în demo dacă Mac-ul a dormit.
- Direcția de reparare: un timeout total per cerere de utilizator (de ex. 25 s warm; mesaj distinct „se încălzește” după 8 s), și anulare în client.
- Ce cod se poate șterge: nimic.
- Legătură cu C1–C4: nou (fiabilitate), nu e legat.

### F-E2. Un 200 cu corp neparsabil (gateway) e raportat ca „răspuns neutilizabil”, nu „indisponibil”
- Simptom: mesaj greșit și 2 apeluri.
- Cauză: `chat()` întoarce `""` când `completionSchema` nu se potrivește (`modelClient.ts:186-189`), iar `callModel` o tratează ca ieșire invalidă și reîncearcă (`:213-221`). `modelStatus` tratează același caz ca unreachable (`:241`).
- Dovadă: `f-fail.ts` caz D.
- Direcția de reparare: un 200 fără `choices` valid = `ai_unreachable`, fără retry.
- Legătură: nou.

### F-E3. Erorile de validare ale lui Interpret sunt 6,7% din turele cu model (eșantion ostil) și nu au o ieșire mai bună decât „încearcă din nou”
- Dovadă: 6 din 90 (`out-f-latenta.txt`). Motivele (din `out-a-cazuri*.txt`): `intent: facts require a factual subject without casting constraints`, `resultType groups allowed only with no Anchor, a Talent Anchor or a Project Anchor`, `groupConditions: use ... member rule`, `positions: use one condition per new member...`, `groupSize: Invalid input`. Adică modelul nu poate exprima intenția în schema fixă (C1), iar omul primește un mesaj generic după până la 25 s.
- Direcția: același răspuns ca la A: refuz explicat în loc de `ai_invalid_output`, plus mai puține reguli de schemă pe care modelul le poate încălca.
- Legătură: confirmă C1 și C2.

## 4. Docs care nu mai corespund codului

Lista e „docs spune X (fișier:linie) / codul face Y (fișier:linie)”. Verificate de mine, cu excepția celor marcate.

1. **Timeout pe laptop.** `docs/05-ops/models.md:129` „The laptop uses `AI_TIMEOUT_MS=30000`”; `.env.local:26` are 90000 (comentariu: „30000 înainte; Sonnet prin proxy are nevoie de 10-50 s”); `ai.md:21` și `modelClient.ts:38` default 20000. Trei valori pentru aceeași setare.
2. **Cazul „cineva”.** `docs/01-architecture/ai.md:136-138` „For a new ranked search without an Anchor, Interpret selects `people` for individual casting even if the model omits Result Type”; codul recunoaște „casting individual” doar prin `intent=rank`, `talentTypes`, `condition` sau cuvinte (`src/server/ai/interpretConditions.ts:19`: `recommend|recomanda|recomanzi|find|gaseste|who|cine`, `\bcine\b` nu prinde „cineva”). Rulat (`tools/f-docs-check.ts`): „Am nevoie de cineva pentru o campanie de vară” și „Caut pe cineva...” și „Someone for a summer campaign” -> `false`; „Cine ar merge...” și „Recomandă-mi pe cineva...” -> `true`. Fără Anchor, `fillQueryDefaults` dă `groups` (`src/shared/query.ts`, rezultat verificat: `groups`). Aceeași întrebare, cu sau fără „cineva”, dă rezultat de tip diferit.
3. **Verificare cu modelul oprit.** `ai.md:425` „With the model server stopped, a request ... gives `ai_unreachable` within `AI_TIMEOUT_MS`”: adevărat pentru refuz de conexiune (37 ms). Fals pentru 200 cu corp neparsabil (`ai_invalid_output`, F-E2) și pentru pierdere de pachete (timeout).
4. **Timeout și retry.** `ai.md:44` „aborts after `AI_TIMEOUT_MS`”: codul aplică timeout-ul per apel (`modelClient.ts:158`) și în plus 240 s pentru pregătirea managed (`:165`); docs nu spun că timpul total poate fi 2x sau mai mult.
5. **`demo-script.md`: țintele de viteză.** `demo-script.md` „Speed targets”, „Interpret under 4 s”, „confirmed by the tests in models.md”; măsurat azi 5,1 s mediană, 68/90 de ture peste 4 s, 7,9–9,2 s la ultima rulare (F2). `models.md` însuși spune că 4 s nu e limită superioară.
6. **Cache-ul de Pitch „în memoria serverului”.** `demo-script.md` „Pitch (step 2): under 6 s, instant on second open”; `risks.md:39` „Do not restart the server: the cached Pitch lives in its memory” și `risks.md:8`; `ai.md:241` „the Pitch cache” în memoria app. Codul: `const cache = new Map(...)` în `src/server/ai/pitch.ts:91`, per proces. Pe Cloudflare Workers fiecare izolat are memoria lui (comentariul din `modelClient.ts:90-91`: „the Worker in production runs many isolates that share no memory”). „Instant la a doua deschidere” nu e garantat în producție; pe laptop (`dev:cloud`, un proces) da.
7. **`demo-script.md` e legat de data de 13 dec.** `demo-script.md:7` „Demo date: 13 December 2026, so „next month” is January 2027”. În ianuarie 2027 „luna viitoare” înseamnă februarie 2027 și step 1 și step 4 („următoarele două luni”) schimbă perioadele; rezultatele (ex. blocajele de calendar demo) pot diferi. Verificat azi (19 dec.): step 1 dă Drăcea 71, BRomania 69, Mădălin Cîrje (ext) 69, Codin Maticiuc (ext) 69, George Tănase 67, exact ca în docs; `luna viitoare` = 2027-01-01..31 doar până la 31 dec.
8. **`demo-script.md` step 1 „Filter Chips ... No paragraph of text” / ecranul „Ranked cards”** față de Ask conversațional (`docs/02-ui/screens/ask.md:45`, PR #79): nu am rulat interfața (zona agentului E). De revizuit „Screen must show” pentru toate cele 7 pași.
9. **`risks.md` și secțiunile „Before leaving home on Saturday”, „At the venue” din `models.md` sunt scrise pentru 12–13 dec.** (`risks.md:#22-24`, „Before the preliminaries (19:30)”, „Between jurors”; „SSH tunnel”/hotspot). Nu există echivalent pentru o prezentare unică de 20 de minute la Global. Tabelul „Record the results” (`models.md:287`) și „Done means” (`models.md:318`) sunt goale/nebifate, deși modelele au fost alese.
10. **`stack.md` „Done means” #1: `npm install`, `npm run db:up`, `npm run dev`** și `stack.md` „Neon: Use the pooled Neon runtime URL for both development and deployment” (`.env.example:3-4`: „Everyone uses the runtime connection”) față de `.env.local:7` care pointează la `localhost:5432/globalconnect` (Docker, schemă veche fără `talents.gender` după brief) cu comentariul „Neon e în .env.cloud.local”. Neon se pornește doar cu `npm run dev:cloud` (`dev-cloud.mjs`, `stack.md` layout). `npm run dev` pe `.env.local` curent nu dă o aplicație funcțională. Nu am rulat `db:up` (baza Docker, interzisă de brief).
11. **`AGENTS.md` §5 „These scripts ... must exist with these names”.** Toate cele 9 din tabel există în `package.json:12-24`. Lipsesc din tabel, dar sunt folosite de docs: `dev:cloud`, `ai:check`, `test:catalogue`, `db:import`, `db:gender`, `build:cloudflare`, `deploy:cloudflare`, `portraits`. `AGENTS.md` §6.1 („typecheck, lint, test pass”): azi `npm run typecheck` dă 3 erori și `npm run lint` 5 erori + 3 avertismente, **toate** în `pregatire/explorare/tools/*.ts` (scripturile agenților): `tsconfig.json:25-30` include `**/*.ts` și `eslint.config.mjs:10-20` nu ignoră `pregatire/`. Codul din `src/` nu are nicio eroare.
12. **`ai.md` „In the interface” „The answer to a question is Filter Chips and cards. No model text is shown except the Pitch.”** vs. conversația din Ask (răspunsuri „replies” cu etichete și `chat.notify`, `page.tsx` în jur de `:406-425`): de verificat de agentul E; nu afirm contradicție.
13. **`models.md` „Done means” / `ai.md` „Done means” #1** („All example rows ... on the chosen local model and on the hosted model”): neverificat și nedocumentat pentru hosted (F1).

## 5. Testele

### Rezultate (19 dec., working tree cu scripturile agenților în `pregatire/explorare/tools/`)

| Comandă | Rezultat |
|---|---|
| `npm test` | 112 fișiere, **1.484 / 1.484 trec**, 24 s |
| `vitest run src/server/ai` (rulat separat, sub încărcare) | 638 teste în 36 fișiere; o dată `pitchFacts.test.ts:106` a depășit timeout-ul de 5 s (flaky sub CPU încărcat; a trecut în rulările `npm test` și în a doua rulare) |
| `npm run typecheck` | **3 erori**, toate în `pregatire/explorare/tools/` (`d-effect.ts`, `trace.ts`, încă una de același tip). 0 în `src/`. Scripturile mele `f-*` sunt curate (0 erori) |
| `npm run lint` | **5 erori și 3 avertismente**, toate în `pregatire/explorare/tools/` (`b-conn.ts`, `b-stats.ts`, `d-prompt-order.ts`...). `npx eslint pregatire/explorare/tools/f-*.ts` curat |

Cauza: `tsconfig.json:25-30` include `**/*.ts`, iar `eslint.config.mjs` nu ignoră `pregatire/`. Sesiunile 2 și 3 nu pot bifa `AGENTS.md` §6.1 până nu se ia `pregatire/explorare/tools/` din calea `tsc` și `eslint` (excludere în config, care cere aprobare, sau ștergerea scripturilor după sinteză).

### Câte teste verifică formulări exacte

Măsurat, nu estimat, pentru `src/server/ai/*.test.ts`: am rulat toate cele 638 de teste cu un setup care învelește `fakeModel` și numără, per test, câte apeluri la model s-au făcut și câte răspunsuri au fost scriptate (`tools/f-vitest.config.ts`, `f-vitest-setup.ts`, `out-f-testtrace.jsonl`, `f-test-classify.py`, `out-f-test-classify.txt`).

| Grup | Teste | Regulă înainte de model (modelul NU e apelat) | Model scriptat (răspunsul modelului fixat în test) | Fără fakeModel (funcții pure, validatoare, Engine) |
|---|---:|---:|---:|---:|
| `interpret*` | 344 | 136 (40%) | 108 (31%) | 98 (28%) + 2 cu răspuns gol |
| `pitch*` | 153 | 5 | 76 | 72 |
| `extract*` | 41 | 10 | 30 | 1 |
| `evaluation*` | 45 | 0 | 0 | 45 |
| `modelClient`, `modelOutput`, `periods` | 55 | 0 | 8 | 47 |

Tipuri de test și exemple:
- **Formulare exactă, fără model (136):** o propoziție intră, o rută regex răspunde, se verifică Query-ul sau refuzul. Exemple: `interpretPairs.test.ts` (23 din 23), `interpretProjectFacts.test.ts` (23 din 24), `interpretEpisodes.test.ts` (23 din 26), `interpretCreditGuards.test.ts` (16), `interpretSeries.test.ts` (15), `interpretScope.test.ts` (10), `interpretSafeguards.test.ts` (7, de ex. `it.each` la „Keep the first guest and replace the second.” -> motiv `selection`, `it.each` de la sfârșitul fișierului).
- **Model scriptat + propoziție (108):** modelul e „fals”, deci testul verifică post-procesarea de după model (regex + schema), nu înțelegerea. Exemple: `interpretChecks.test.ts` (18 din 19), `interpretHistory.test.ts` (17), `interpretFollowUp.test.ts` (19 din 24). Aceste teste supraviețuiesc dacă forma Query-ului rămâne.
- **Intenții/Query-uri verificate independent de formulare:** în mare parte din cele 98 pure și în `evaluation*`: validatoare de schemă (`interpretSafeguards.test.ts:13-24`, „rejects a valid Query that contradicts ...”), `interpretPrompt.test.ts` (11, construcția promptului), Engine peste Query-uri (`engine/catalogue.test.ts`, 107, din `catalogue.cases.json`).
- Estimare de ansamblu: **136 de 344 (40%) legate sigur de formulări exacte**; până la ~244 (71%) dacă se numără și cele cu model scriptat care testează regex-uri de după model (`normalizeCasting`, `projectParticipation`, `excludeFromSearch` etc.). Mai puțin de un sfert din testele Interpret ar rămâne neschimbate după o schimbare a arhitecturii.

### Ce ar pica

- **Dacă regulile regex se înlocuiesc cu „modelul alege una din câteva forme exacte” (propunerea lui A).** Cele 136 de teste „regulă înainte de model” se șterg sau se rescriu (nu mai există ruta fără model). `src/components/followUp.ts` (95 de linii) e atins de `conversation.test.ts` (10 teste în total; nu am separat câte folosesc `followUp`); acelea dispar sau se mută. Cele 108 cu model scriptat se mențin doar dacă schema `queryInputSchema` rămâne (A propune să adauge `projectFacts` și operații pe ecran, deci schema se schimbă și o parte se rescriu). Total de atins: ~140 sigur, ~250 probabil. Rămân neatinse: pitch (153), extract (41), evaluation (45), modelClient (32) și tot Engine-ul.
- **Dacă scorul se înlocuiește cu argumente din credite (propunerea lui B).** Fișierele de Engine cu asertări pe puncte: `scorePerson.test.ts` (35), `scoreGroup.test.ts` (10), `workedExamples.test.ts` (19), `fraction.test.ts` (10), `demo.test.ts` (31, cu echipa și ordinea din demo), `quality.test.ts` (9), plus părți din `engine.test.ts`, `groups.test.ts`, `projectGroups.test.ts`, `connectionPreference.test.ts` (16 mențiuni de scor), `projectConnections.test.ts` (15). Număr, la nivel de fișier: ~115 sigur, până la ~160 cu cele parțiale (estimare după numărul de teste per fișier și frecvența cuvintelor „score/points”; nu am rulat cu scorul schimbat). `catalogue.test.ts` (107) verifică seturi de Talente, nu scoruri: rezistă. În plus, `evaluationL6.test.ts` (27) și `pitch*.test.ts` citesc `.score` în câteva locuri.

### Suitele live (`npm run test:catalogue`, `src/server/ai/evaluation*.ts`)

- Rulează împotriva aplicației pornite (`APP_ORIGIN`, implicit `localhost:3000`) și a modelului real: trimit doar întrebarea (și Query-ul anterior) la `/api/ai/interpret`, apoi Query-ul la `/api/opportunities` (`evaluateCatalogue.ts`, `evaluation.ts`). Nu apelează Extract.
- Seturi: `catalogue` (100 de cazuri factuale din `src/engine/catalogue.cases.json`, cu Query și Talente așteptate), `scenarios` (17 editoriale + 3 controale: grupuri, pauze/refuz, revizuiri de Pitch), `l6` (lotul L6); variante `ro`, `plain` (fără diacritice), `en`.
- Măsoară per caz (`Measurement`, `evaluation.ts:11-23`): intenție, identități referite, condiții istorice, filtre echivalente, **Query exact**, **mulțimea de Talente**, dovezi, refuz explicat (`paused`), rafinare cu întrebare anterioară, revizuire de Pitch, timp. Trec/pică strict pe Query exact + Talente.
- Concluzie: sunt deja baza cea mai bună pentru o suită de regresie pe intenții, pentru că măsoară pe modelul real și pe formulări libere (3 variante de limbă). Lipsuri pentru planuri: (1) nu au un câmp „tipul răspunsului” (fapte / listă / echipă / evaluare selecție / idee / refuz) ca asertare principală, doar Query exact (rigid: orice formă nouă de Query pică toate cazurile); (2) continuările pe ecran sunt doar `previousQuestion`, fără starea ecranului (listă afișată, card selectat); (3) calitatea refuzului nu e măsurată (doar că există); (4) rulare lentă: ~5 s per caz x 100 x 3 variante, ordinul a 25–30 de minute pe Mac, neexecutat de mine ca să nu încarc modelul; (5) dependență de Mac pornit și de promptul cald, deci nu e un test de CI.
- Fix mic pentru regresie fără Mac: `fakeModel` din `src/server/ai/fakeModel.ts` permite teste deterministe ale post-procesării, dar nu ale înțelegerii.

## 6. Riscuri pentru demo (ordonate)

P = probabilitate, I = impact. Scara: mare/medie/mică.

| # | Risc | P | I | Dovadă | Ce se face înainte de ianuarie |
|---|---|---|---|---|---|
| R1 | Întrebare liberă din public: răspuns greșit, refuz, sau `ai_invalid_output` după 5–25 s (6,7% din turele cu model, eșantion ostil; C1, C2) | mare | mare | F-E3, `a-intelegere.md` | Cele 3–4 scenarii de demo trec printr-o suită de regresie pe formulări variate; mesaj de refuz cu alternativă; nu se depinde de întrebări libere în prima jumătate |
| R2 | Primul request e rece (idle 30/20 min, după miezul nopții, evacuare prin 3 sloturi) și laptopul nu are `LOCAL_MODEL_MANAGER=true` (`.env.local`) | medie | mare | F1, F-E1; rece 70–80 s, timeout 90 s | `LOCAL_MODEL_MANAGER=true` pe orice mașină de demo; deschis Ask cu 10 minute înainte și așteptat `ready` pentru `/app` și `/app/edit` (Pitch și Extract sunt pe alt prompt); `ai:check`; niciun alt test de prompt pe Mac în ziua demo-ului (3 sloturi Interpret fără namespace) |
| R3 | Lanțul acasă cade (curent, internet, Tailscale/Funnel, macOS repornit, sleep) | mică-medie | foarte mare (nu există alternativă pregătită) | F1 | Hosted pregătit și testat o dată pe scenarii; AI Switch oprit ca fallback pentru fapte; înregistrare video; verificat pornirea automată și sleep-ul; cineva acasă |
| R4 | Latență peste așteptări: mediană 5,1 s, p90 6,9 s, cu retry 11 s; azi 7,9–9,2 s la step 1 (concurență posibilă) | mare | medie | F2; ținta `demo-script.md` „under 4 s” | Țintă realistă (5–8 s) și un mesaj care ocupă timpul (ce a înțeles); întrebări scurte cu rute regex (ms) pentru demo; reducerea retry-ului prin scheme mai tolerante |
| R5 | Date schimbate în timpul sau înainte de demo: loturi noi (listele din prompt se schimbă, prompt nou = rece), aprobări în Edit pe Store-ul comun (Data Version crește; `POST /api/ai/pitch` răspunde `invalid_request` „Active Data changed”, mesaj „Căutarea nu e validă. Verifică filtrele.”, `route.ts` pitch) | medie | medie | cod + `models.md` | Înghețat Store-ul cu 24 h înainte; după orice import: `--prepare`/`prepare` și rulat scenariile; cleanup după repetiții (aprobarea „Drăcea indisponibil” se anulează printr-o Proposal) |
| R6 | `demo-script.md` legat de data de 13 dec.; „luna viitoare” = februarie în ianuarie; step 4 „următoarele două luni”; scorul și ordinea (egalități la primul loc: step 5 are 80 vs 79) pot ieși altfel | certă (schimbare) | medie | F4-7 | Rescris scriptul cu date explicite sau verificat în ziua demo-ului; repetiție pe data reală |
| R7 | Fără semnal în interfață dacă modelul e cald sau căzut; omul vede o eroare abia la prima întrebare | mare | medie | `layout.tsx:18-25`, nicio folosire a `/api/ai/status` | Verificare manuală în checklist (`prepare` -> `ready`); opțional, un mic indicator (decizia aparține planului frontend) |
| R8 | Pitch: cache nepartajat pe Workers; Pitch automat la deschiderea cardului (+4 s, 2–6,4 s) pe același worker 26B cu Extract | medie | mică | F4-6 | Deschis cardurile de demo cu 5 minute înainte; rulat demo-ul din același origin (nu garantează izolatul) |
| R9 | Edit/Extract nu e măsurat (țintă „under 6 s”); schimbă Store-ul comun, deci nu l-am rulat | medie | medie | lipsă (nu s-a atins Edit) | Măsurat cald înainte de ianuarie pe copie de date, separat de producție |
| R10 | Neon: conexiune nouă per cerere pe Workers (~0,5 s), `Pool` fără `connectionTimeoutMillis`; căderea Neon dă `internal` și o pagină goală | mică | mare | F1, F3 | Timeout la conectare, mesaj dedicat; verificare `db:up`/meta înainte de demo |
| R11 | `typecheck` și `lint` roșii din scripturile de explorare; un test (`pitchFacts.test.ts:106`) cu timeout 5 s sensibil la încărcare | certă | mică (proces) | F5 | Excluse/șterse `pregatire/explorare/tools` din `tsc`/`eslint`; ridicat `testTimeout` sau marcat testul |
| R12 | Doi dezvoltatori (sesiunile 2 și 3) schimbă aceleași fișiere: `shared/api.ts`, `shared/query.ts`, `messages/*.json`, `ask.md`, `page.tsx` | mare | medie | F7 | Proprietar unic și ordine de merge (mai jos) |
| R13 | Rețea instabilă la fața locului (dacă se rulează de pe laptop spre Funnel sau Worker): fără retry la eșec de rețea (corect, evită dubla generare) | medie | medie | `modelClient.ts` (comentariu „Never retry ambiguous failures”) | Hotspot de rezervă; testat de pe altă rețea decât cea de acasă |

## 7. Complexitatea

- `agent-rules.md:26` cere „files under about 200 lines”. Din 222 de fișiere non-test din `src/`, **17 depășesc 200 de linii**: `src/app/app/page.tsx` 1.055, `CardDetail.tsx` 461, `FiltersPanel.tsx` 383, `interpret.ts` 360, `shared/query.ts` 340, `modelClient.ts` 290, `app/app/edit/page.tsx` 290, `OpportunityCard.tsx` 285, `shared/opportunity.ts` 267, `globe-camera.ts` 232, `db/schema.ts` 228, `interpretSafeguards.ts` 220, `ProposalCard.tsx` 216, `extract.ts` 212, `pitchFacts.ts` 207, `pitchReasons.ts` 205, `pitch.ts` 201. `page.tsx` e de 5 ori limita: 26 de commit-uri în 6 zile (13–19 dec.), starea conversației, interogarea, Pitch, selecția, comparația, filtrele și erorile într-un singur component.
- Cele mai cuplate: `src/shared/api.ts` (importat de **60** de fișiere non-test, 11 commit-uri de la 13 dec.), `src/shared/query.ts` (**58**, 13 commit-uri), `src/shared/opportunity.ts` (41). Orice schimbare de contract atinge zeci de fișiere și teste. `messages/ro.json` și `messages/en.json` (733 de linii fiecare, chei identice obligatorii): **40** de commit-uri în 6 zile. `docs/02-ui/screens/ask.md` (276 de linii): 19 commit-uri în 6 zile.
- Interpret: 18 fișiere `interpret*.ts` pe trei straturi de reguli (client `followUp.ts`, server înainte de model, server după model), cu ordinea legată de `interpretCasting()` din `interpret.ts`; `trace.ts` trebuie să copieze manual ordinea, semn că ordinea nu e testată ca atare.
- Ce face riscante schimbările paralele din sesiunile 2 și 3:
  1. **Contractul `Query` și `InterpretAnswer`.** Planul de backend (A: ecranul trimis serverului, operații pe ecran, `projectFacts` scris de model) schimbă `interpretBodySchema` și `queryInputSchema` din `shared/api.ts` / `shared/query.ts`; frontend-ul le citește în 58–60 de locuri și trimite corpul din `api-client.ts:47-49` și `page.tsx:452`. Proprietar unic: backend publică întâi tipurile (un PR mic, doar `shared/`), frontend rebase peste.
  2. **`followUp.ts` e atins de ambele.** Backend vrea să-l șteargă (A3, A5); frontend îl apelează în `submitQuestion` (`page.tsx:412`). Se șterge într-un PR comun, după ce serverul acoperă continuările.
  3. **`messages/*.json`.** Frontend adaugă/redenumește chei (limbaj, fără jargon), backend adaugă mesaje de refuz și avertismente (`warnings.*`, `errors.*`). Cheile trebuie identice în ambele limbi (`AGENTS.md` regula 6), deci conflicte garantate la merge. Prefixe separate per sesiune (`refusal.*` backend, restul frontend) și merge secvențial al fișierelor JSON.
  4. **`docs/02-ui/screens/ask.md`** (frontend, 19 commit-uri) și `docs/01-architecture/ai.md` / `query-spec.md` (backend): „docs primele”, dar fiecare sesiune își are propriul fișier; contractul comun se scrie într-un fișier separat.
  5. **`page.tsx` 1.055 de linii.** Dacă frontend-ul îl sparge în componente, orice schimbare de backend în `submitQuestion`/`ask.status` intră în conflict. Recomandat: frontend-ul extrage mai întâi hook-urile (Ask state, erori) într-un PR separat, înaintea oricărei schimbări de contract.
  6. **Mac-ul comun.** Ambele sesiuni vor testa prompturi (regula 17); 3 sloturi Interpret fără namespace pe branch: o sesiune evacuează prefixul celeilalte și al producției. Coordonare sau rulat testele cu `fakeModel` și `--no-model` cât se poate.
  7. **Config care blochează gate-ul** (F5): `tsconfig.json` / `eslint.config.mjs` vs `pregatire/`.

## Ce merge și trebuie păstrat

- **Un singur client de model** (`modelClient.ts`, 290 de linii, 32 de teste): coduri `ai_*` clare, timeout, retry o dată cu erorile, jurnal fără secrete, fără retry la eșec ambiguu (nu dublează generarea), `202 preparing` cu poll. Dovadă: `f-fail.ts`, toate 10 cazurile se comportă cum scrie `ai.md`, cu excepția cazurilor din F-E1/F-E2.
- **Căderea modelului nu strică aplicația:** `ai_unreachable` în 37 ms, mesaj în română, filtrele rămân; AI Switch oprit ascunde Composer-ul și funcționează fără modele (`ask.md:203`).
- **Pregătirea și reînnoirea în fundal** (`/api/ai/prepare`, `layout.tsx`, 60 s) și `npm run ai:check`: bune ca idee; lipsește doar indicatorul și activarea pe laptop.
- **Store-ul și Engine-ul sunt rapide:** citire 37 ms (pool cald), Engine 7–25 ms; faptele regex răspund în 1–27 ms.
- **Datele demo-ului reproduc docs:** step 1 dă Drăcea 71, BRomania 69, Mădălin Cîrje 69, Codin Maticiuc 69, George Tănase 67, exact ca `demo-script.md` (rulat 18 dec., cu model cald).
- **Testele:** 1.484/1.484 trec în 24 s; codul din `src/` nu are nicio eroare de tip sau lint; suitele `test:catalogue` măsoară pe modelul real cu 3 variante de limbă.
- **Sesiunea hosted:** cookie semnat HMAC, HttpOnly, 8 h, rate limit per instanță, parola nu se stochează (`providerSession.ts`).

## Întrebări pentru om

1. **De unde se rulează demo-ul:** Worker-ul de producție (`globalconnect.sergiulefter.com`) sau laptopul? Recomandare: producție ca principal (are `LOCAL_MODEL_MANAGER` și pregătirea, dacă secretul e setat; de verificat), laptop cu `dev:cloud` ca rezervă, cu `LOCAL_MODEL_MANAGER=true`.
2. **Cine verifică secretele Worker-ului** (`LOCAL_MODEL_MANAGER`, `AI_TIMEOUT_MS`, `HOSTED_*`)? Eu nu le văd din repo. Recomandare: o verificare scrisă în checklist, nu din memorie.
3. **Pregătim un model hosted ca rezervă?** Recomandare: da, un provider real cu API OpenAI-compatibil, o singură rulare de scenarii de demo (nu benchmark, ca să nu încalce `predare.md` §10) și un `HOSTED_ACCESS_PASSWORD` separat. Proxy-ul Claude-CLI nu e potrivit (10–50 s/apel). Decizie de buget și de ce date trimiți unui furnizor extern (datele sunt publice, dar docs spun „datele rămân în casă”, `demo-script.md` step 7).
4. **Mac-ul acasă:** pornire automată după repornire, sleep dezactivat, UPS, cine e acolo în ziua demo-ului? Nu pot verifica din repo.
5. **Politica de timeout:** acceptați un timeout total per întrebare (ex. 25 s) cu un mesaj „modelul se încălzește”? Recomandare: da (F-E1).
6. **`pregatire/explorare/tools/` din `tsc` și `eslint`:** excludere în config (cere aprobare, e config) sau ștergere după sinteză? Recomandare: ștergere după ce planurile sunt predate, ca gate-ul `AGENTS.md` §6.1 să fie verde pentru sesiunile 2–3.
7. **Data prezentării** (pentru înghețarea Store-ului, rescrierea `demo-script.md` și ora la care se pregătește Mac-ul).
8. **Mac-ul comun în perioada de lucru:** sesiunile 2–3 și demo-ul împart 3 sloturi Interpret fără namespace. Recomandare: o zi/oră de „liniște” înainte de prezentare, fără teste de prompt.
9. **Decizie importantă pentru agentul de coordonare (a doua opinie):** dacă modelul alege dintr-un set de forme exacte (propunerea lui A), cele ~136 de teste regex și `followUp.ts` dispar. Cost: ~140 de teste; câștig: dispar ~2.200 de linii de reguli (cifra din `predare.md`). Recomandare mea din zona operare: da, dar numai cu suita live ca plasă de siguranță (extinsă cu „tipul răspunsului”) și cu hosted pregătit, pentru că devine singurul strat care înțelege intenția.

## Ce n-am apucat

- **Extract (Edit)** nu l-am măsurat: scrie în Store și e interzis; nici Pitch sub sarcină concurentă. Pitch: doar cifrele agentului C.
- **Logurile Mac-ului** (confirmarea `GC SSD restored`/`GC hit`) și starea launchd, sleep, pornire automată: fără acces. Cele 32 s după miezul nopții sunt consistente cu SSD + dată, dar nu confirmate.
- **Comportamentul real al Funnel-ului** când nodul e offline, și limitele Cloudflare (timp de execuție, planul): neverificate; am simulat doar servere locale.
- **Configurarea Worker-ului de producție** (secrete, `LOCAL_MODEL_MANAGER`): invizibilă din repo.
- **Rularea live a `npm run test:catalogue`** (100 de cazuri x 3 variante, 25–30 min pe Mac) și orice rulare hosted: nu am vrut să încarc modelul comun; deci nu am o măsurătoare a stabilității pe 100 de cazuri, doar eșantionul de 135 de ture.
- **Interfața reală în browser** (ce se vede la eroare, stare de încărcare, telefon): zona agentului E; afirmațiile despre UI din F1/F3 sunt din cod.
- **Câte teste pică efectiv** la schimbarea regulilor/scorului: estimate din numărul de teste per fișier și din clasificarea măsurată a apelurilor la model, nu rulate cu codul schimbat.
- **Baza Docker** (`.env.local`) și `npm run db:up`: nefolosite, conform brief-ului.

## Fișiere create

`pregatire/explorare/f-operare.md` (acesta) și, în `tools/`: `f-latenta.py`, `out-f-latenta.txt`, `f-fail.ts`, `out-f-fail.txt`, `f-store-down.ts`, `out-f-store-down.txt`, `f-store-time.ts`, `out-f-store-time.txt`, `f-docs-check.ts`, `f-vitest.config.ts`, `f-vitest-setup.ts`, `f-test-classify.py`, `out-f-testtrace.jsonl`, `out-f-test-classify.txt`, `f-demo-cazuri.json`, `out-f-demo.txt`, `f-demo-warm.json`, `out-f-demo-warm.txt`.
