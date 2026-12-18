# Contractul backend – frontend

Sesiunea 1, 19 dec. 2026, pe `main` la `f772257`. Cauzele (K1–K9) sunt în
`pregatire/explorare-constatari.md`, deciziile (D1–D8) în `pregatire/decizii.md`.
Codul de mai jos fixează numele și formele. Schemele Zod se scriu la pasul B1 din `plan-backend.md`.

## 1. Reguli

1. **Totul e aditiv până la curățare.** Câmpurile de azi (`query`, `warnings`, `score`, `reasons`) rămân
   în răspunsuri până la pașii B8 și F8. Interfața veche merge pe serverul nou și invers: fiecare push pe
   `main` ajunge în producție (`stack.md`, „Public deployment”), deci fiecare merge trebuie să țină
   aplicația întreagă. Regulile exacte sunt la §2, „Compatibilitatea”.
2. **Serverul trimite coduri, id-uri, numere și date, niciodată propoziții.** Textele sunt în
   `messages/*.json` (AGENTS.md regula 6), scrise de frontend. Excepția rămâne Pitch-ul.
3. **Un singur proprietar pe fișier comun:**

| Fișier | Proprietar | Cealaltă sesiune |
|---|---|---|
| `src/shared/**` | backend | cere schimbarea în acest fișier, nu o face |
| `messages/ro.json`, `messages/en.json` | frontend | backend nu adaugă chei; codurile noi sunt la §2 și §4 |
| `docs/02-ui/**` | frontend | – |
| `docs/00-product/**`, `docs/01-architecture/**`, `docs/03-data/**`, `docs/05-ops/**` | backend | – |
| `src/app/app/**`, `src/app/api-client.ts`, `src/components/**`, `src/i18n/**` | frontend | excepție: B1 mută două funcții din `conversation-state.ts` (§5) |
| `src/engine/**`, `src/server/**`, `src/app/api/**`, `data/seed/**` | backend | – |

4. **Ordinea de merge:** B1 primul (tipurile și textele lui de docs). Apoi ramurile merg în paralel, cu trei
   constrângeri: F4 înainte de B4, F9 înainte de B9 și, la final, F8 înainte de B8.
5. **Docs scrise de unul, cerute de celălalt:** textele din `stack.md` („Landing story”), `glossary.md` și `AGENTS.md`
   cerute de frontend le scrie backend-ul, în pasul numit în planul lui (B1, B2 sau B8).

## 2. `POST /api/ai/interpret`

### Cererea

```ts
{ text, language, current?: Query, screen?: Screen }

Screen = {
  cards: { id: string; memberIds: string[] /* 1–3 */ }[],  // ordinea AFIȘATĂ, max 20
  selected: string | null,   // id-ul cardului ales explicit de om
  picked: string[],          // persoane bifate în lista factuală, max 3
  pitch: boolean,            // ideea sau cardul `selected` are un Pitch pe ecran
}
```

Clientul trimite doar id-uri. Numele le pune serverul din Active Data, deci textul din client nu
ajunge la model. Cardul deschis în „Detalii” **nu** e `selected`; doar „Alege” selectează.

Excepție: la `resultType: "ideas"` cu persoanele fixate de om, singurul card e `selected` fără clic (azi îl
fixează `useConversation.ts:41`), ca „mai amuzant” să aibă la ce se referi.

Reguli de construire: la persoane și grupuri, `id` și `memberIds` vin din `Opportunity`. La lista factuală
`id` = `talentId`, `memberIds` = `[talentId]`, doar pagina afișată. La `resultType: "projects"`, `id` = id-ul
proiectului, `memberIds` = Talentele fixe. La `projectFacts`, `cards` e gol, iar `picked` conține Talentele
întrebării. La `evaluate`, un singur card cu Talentele evaluate, `selected` = acel card.

### Răspunsul

`kind` e obligatoriu. Toate formele au și `query: Query` și `warnings` (tipurile de azi) până la B8.

```ts
| { kind: "search",  query, warnings, notApplied: string[] /* max 5 */ }
| { kind: "show",    query, warnings, show: Show }
| { kind: "refusal", query, warnings, reason: RefusalReason, name?: string, nearest: Query[] /* 0–3 */ }
| { kind: "clarify", query, warnings, code: ClarifyCode, name?: string, options: Query[] /* 0–3 */ }

Show =
| { op: "select",  cardId: string }
| { op: "compare", cardIds: [string, string] }
| { op: "revise",  cardId: string, request: string /* ≤ 200 */ }
```

**Compatibilitatea (până la B8):**
- La `refusal`, `clarify` și `show`, `query` = `current` sau Query-ul implicit, iar `warnings` = un singur
  `out_of_scope`. Are `reason` doar dacă motivul există și în `scopeReasonSchema` de azi; altfel fără `reason`.
  Clientul vechi se oprește la `out_of_scope` (`page.tsx:455`), deci nu pornește o căutare greșită.
- `show` și `evaluate` se trimit doar dacă cererea conține `screen`, adică după F5. Fără `screen`, „se potrivesc X și Y?”
  devine `projectFacts` cu `relationship` pentru două persoane și `clarify: unclear` pentru trei.
- `arguments`, `order` și `evaluation` sunt opționale și nu schimbă nimic pentru clientul vechi.

- **`search`**: interfața rulează `query`. Operațiile „schimbă al doilea”, „păstrează-l pe X și
  găsește-i doi parteneri”, „idee cu ei”, „se potrivesc?” ajung tot aici: serverul calculează Query-ul
  rezultat. `notApplied` conține cuvintele exacte din întrebare care n-au putut deveni filtru („vară”), inclusiv a doua parte a unei cereri duble.
- **`show`**: doar starea ecranului, fără căutare nouă. `revise` deschide cardul și trimite `request` la
  `/api/ai/pitch`.
- **`refusal`**: nu se rulează nimic. `nearest` sunt Query-uri valide, construite determinist de server
  din motiv și din persoanele sau proiectele numite. Fiecare devine un buton.
- **`clarify`**: lipsește o informație. `options` devin butoane.

```ts
RefusalReason = "price" | "popularity" | "plan" | "chat" | "missing_credits" | "missing_episode"
              | "feasibility" | "capacity" | "pair_history" | "unknown_person" | "unsupported"
ClarifyCode   = "ambiguous_name" | "campaign_brief" | "which_result" | "unclear"
```

| Cod | Când | `nearest` / `options` |
|---|---|---|
| `price` | „cât costă INNA” | „Cu cine a lucrat INNA?”, „Pe ce piese apare INNA?” |
| `popularity` | „cel mai cunoscut” | căutarea de pe ecran, dacă există; altfel gol |
| `plan` | „fă-mi un plan de campanie” | aceleași opțiuni ca `campaign_brief` |
| `chat` | salut, „ce poți să faci?” | 3 Query-uri din scenariile de demo |
| `missing_credits` | „cine a scris piesa” | faptele proiectului sau ale persoanei numite |
| `feasibility` | „e liberă vineri?”, „încape în buget?” | gol; textul trimite la Edit |
| `capacity` | 3 invitați la un episod cu 2 locuri | același Query, cu grupul de mărimea permisă |
| `pair_history` | „cine a fost invitatul cui?” | `projectFacts` relationship pentru cei doi |
| `missing_episode` | episod care nu e în catalog | episoadele seriei |
| `unsupported` | orice altceva din afara aplicației | căutări pornite de la persoanele sau proiectele numite; fără nume, gol |
| `unknown_person` | nume care nu e în date, la o cerere despre el | gol; `name` e completat |
| `ambiguous_name` | „Alex” | câte un Query pe fiecare persoană posibilă, max 3 |
| `campaign_brief` | „am nevoie de cineva pentru o campanie” fără brand, public sau platformă | persoane active pe Instagram, TikTok, YouTube |
| `which_result` | „schimbă-l pe al doilea” când nu e clar cine | gol; textul cere să alegi un card |
| `unclear` | modelul a dat de două ori un răspuns invalid | Query-uri din numele recunoscute în întrebare |

După un refuz, `current` rămâne căutarea de pe ecran.

**Motivele de azi care nu mai există ca text:** `past_projects` → faptele persoanei numite (`search`) sau `clarify: unclear`;
`selection` → `clarify: which_result`; `one_talent` → `clarify: unclear`, cu opțiuni din persoanele numite; `clarify` → `clarify: unclear`,
iar dacă există mai multe proiecte cu același titlu, opțiunile sunt proiectele. Niciunul nu devine `unsupported`.

### Erori noi

`errors.ai_warming` (503): modelul gestionat se încarcă. Interfața reia singură, cel mult 90 s.
`ai_timeout` se aplică întregii întrebări, inclusiv retry-ul (25 s). `ai_invalid_output` nu mai apare la
Interpret: devine `clarify: unclear`.

## 3. `Query`: câmpuri noi

```ts
evaluate?: { talentIds: string[] /* 2–3 distincte */, projectType?: ProjectType }
```

Evaluarea unei selecții: „se potrivesc împreună?”, „de ce ăștia trei?”, „e mai bun Selly sau Micutzu?”.
Persoanele se aleg în ordinea: cele numite; `picked`; cardul `selected`; toate cardurile, dacă sunt 2–3 carduri de
câte o persoană; primul grup, dacă ecranul e o listă de grupuri. Altfel: `clarify: which_result`. Antetul numește mereu
persoanele, deci omul vede despre cine e răspunsul.
Se comportă ca `projectFacts`: doar cu `intent: "facts"`, fără alte filtre; `resultType` implicit devine `groups`.

În condiția `history` apare `genreIds?: string[]` (genul proiectului sau al seriei părinte). Modelul îl scrie
deja singur; azi e respins (K2). La `pairHistory` nu se schimbă nimic.

Cu D2 = B, la B8 dispar `profile`, `goal` și `connectionPreference`. Preferința „oameni noi / care au
mai lucrat” rămâne prin `collaboration` (există: `never_worked`, `worked_before`).

## 4. `POST /api/opportunities`: câmpuri noi în `Answer`

```ts
order?: OrderCriterion[]                 // la listele clasate și factuale, în ordinea aplicării
opportunities[].arguments?: Argument[]   // 1–4, cele mai importante primele
evaluation?: {
  members: { talentId: string; arguments: Argument[] }[],
  pairs: { talentIds: [string, string]; credits: ProjectCredit[];
           lineups: ProjectCredit[]; via?: { talentId: string; credits: [ProjectCredit, ProjectCredit] } }[],
}
```

În `evaluation.pairs[]`: `credits` = lucru direct, `lineups` = același afiș, `via` = prin cineva. Rândurile sunt
`ProjectCredit`, ca la `projectFacts`, deci lista de credite din `ProjectFactList.tsx` se poate refolosi
(componenta întreagă nu: cere și `request` și `archive`).

```ts
Argument =
| { code: "guest_shows",     talentId, episodes: number, shows: { projectId, count }[] /* max 3 */, lastProjectId, lastDate }
| { code: "credits",         talentId, count, lastProjectId, lastDate }   // când cererea nu are tip de proiect
| { code: "open_role",       talentId, projectId, role }                   // la proiecte pentru o persoană
| { code: "type_credits",    talentId, projectType, count, lastProjectId, lastDate }
| { code: "music_credits",   talentId, count, inAnchorGenres: boolean, lastProjectId, lastDate }
| { code: "worked_together", talentIds: [a, b], count, lastProjectId, lastDate }
| { code: "connected_via",   fromId, viaId, toId, projectIds: [p1, p2] }
| { code: "shared_people",   talentIds: [a, b], viaIds: string[] /* 1–3 */, role: "producer" | "any" }
| { code: "same_bill",       talentIds: [a, b], projectId, date }
| { code: "no_type_credits", talentId, projectType }
| { code: "no_link",         talentIds: [a, b] }

OrderCriterion = "open_role" | "distinct_shows" | "host_link" | "last_appearance" | "genre_songs" | "music_partners"
  | "shared_producers" | "pairs_worked" | "pairs_new" | "format_experience" | "type_credits" | "credit_count" | "last_credit" | "name"
```

`arguments` și `order` se adaugă indiferent de D2. Doar scoaterea lui `score`, `reasons`, `risks` și `unknowns`
(B8) depinde de D2 = B. `unknowns` nu se mai afișează în nicio variantă; „disponibilitatea nu e verificată”
se deduce din `query.periodStart === null`.

`opportunities[].arguments` poate fi gol doar când persoana nu are niciun credit.

**Pitch** (`POST /api/ai/pitch`): `revise.shownTitles?: string[]` (max 5), titlurile ideilor deja arătate pe acest card.
Serverul cere o idee diferită de ele. `revise.constraints` acceptă și note („mai amuzant”), ca azi.

Listele factuale (`facts`) vin gata ordonate: numărul de credite care satisfac întrebarea, apoi data
ultimului credit, apoi numele.

## 5. Funcții comune

`replaceMember`, `selectedQuery`, `canReplace` se mută din `src/components/conversation-state.ts` în
`src/shared/selection.ts` (pure, aceleași semnături). `conversation-state.ts` le re-exportă, deci importurile
din interfață nu se schimbă. Butoanele rulează funcția în client. Pentru o cerere scrisă, serverul
rerulează Engine-ul pe `current`, verifică ordinea față de `screen.cards` și aplică aceeași funcție. Dacă ordinea
s-a schimbat, răspunde `clarify: which_result`.

## 6. Ce apare pe ecran, pe tip de răspuns

Antetul, la toate: **o propoziție** generată de interfață din Query („Persoane pentru INNA, pentru o piesă,
cu care nu a mai lucrat”), cel mult 2 chip-uri pentru ce nu încape în propoziție, și linia „Nu am putut filtra după
«vară»” când `notApplied` nu e gol.

| Răspuns | Sursa | Pe card | În „Detalii” | Nu mai apare |
|---|---|---|---|---|
| **Listă factuală** (persoane) | `facts` + `order` | nume, tip, câte apariții, ultimul credit (dată, titlu, rol), „Alege” | toate creditele cu sursă, Divizia, urmăritorii | ordinea alfabetică, „Mod de căutare”, „Participări documentate · 2” lângă un singur credit |
| **Fapte despre proiecte** (una sau două persoane) | `projectFacts` | dată, tip, titlu, rolul fiecăruia, sursa; festivalurile separat, „pe același afiș” | – | chip-urile, cele două paragrafe de precizări (devin „i”) |
| **Listă clasată** (persoane) | `opportunities[].arguments` + `order` | nume, tip, 2–3 argumente, „Detalii”, „Alege”; deasupra listei „Ordonate după: …” | toate creditele relevante, linia de metrou, Pitch, profilul public | scorul, „Locul 1”, „De ce primul”, „?1”, `reach_gap`, onorariul, „Versiunea datelor”, „Profil de punctaj”, „Obiectiv” |
| **Echipă** (2–3) | la fel | membrii, o propoziție despre legătura dintre ei, un argument pe membru | legătura pe fiecare pereche, creditele | scorul, rangul repetat pe Glob |
| **Evaluarea unei selecții** | `evaluation` | „Ce arată datele despre X, Y și Z”; pe fiecare pereche: ce au făcut împreună, prin cine sunt legați sau „nicio legătură documentată”; pe fiecare persoană, un argument | toate creditele pe pereche | orice verdict, scor sau procent |
| **Idee** (nume fixe) | `opportunities[0]` + Pitch | format, numele, un fapt comun, Pitch-ul deschis direct | de ce formatul, creditele, formatul alternativ | „Compatibilitatea grupului 66”, rangul |
| **Proiecte pentru o persoană** | `opportunities[].project` | titlu, tip, rolul posibil, un argument | locurile, restul argumentelor | scorul, profilul |
| **Refuz** | `refusal` | întrebarea omului în conversație, motivul într-o propoziție, butoane din `nearest` | – | exemplul fix, prefixul „Rezultatele sunt de la căutarea anterioară” |
| **Clarificare** | `clarify` | o întrebare scurtă, butoane din `options` | – | `chat.clarify` generic |
| **Pauză** (`unverified`) | ca azi | „Nu pot verifica «…»” + „Caută fără asta” | – | „Căutare suspendată”, „Date insuficiente” |

Dacă D2 = A: cardul clasat arată aceleași argumente plus scorul, mic, în „Detalii”, fără bară și fără „De ce primul”.

## 7. Verificarea contractului

- B1 livrează câte un exemplu valid pentru fiecare formă în `src/shared/contractExamples.ts` (date, fără teste);
  `src/shared/contract.test.ts` le trece prin schemă. Frontend-ul folosește aceleași exemple în testele
  lui până când serverul produce formele. Codul aplicației nu le importă.
- Orice schimbare a contractului se scrie întâi aici, într-un commit separat, semnalat celeilalte sesiuni.
