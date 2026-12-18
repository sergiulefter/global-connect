# Brief comun pentru subagenții de explorare

Scris de sesiunea 1 (explorare) pe 18 dec. 2026, `main` la `f772257`. Citește-l tot.

## 1. Ce citești întâi

1. `pregatire/explorare/predare.md`: secțiunile 2, 4, 6, 8 și 10 obligatoriu. Restul e context.
2. `AGENTS.md` (regulile repo-ului) și docs-urile zonei tale (`docs/`).
3. Acest fișier, până la capăt.

## 2. Reguli stricte

- **Nu modifici nimic** în `src/`, `docs/`, `messages/`, `data/`, `AGENTS.md` sau în config. Nu instalezi
  pachete în repo. Scrii DOAR în `pregatire/explorare/` (raportul tău și eventuale scripturi
  ale tale în `pregatire/explorare/tools/`, cu prefixul zonei, de ex. `tools/b-ties.ts`).
- **Nu scrii nimic în Store (Neon).** Fără `POST /api/ai/extract`, fără `POST /api/proposals`, fără
  decizii pe Proposals, fără `db:*` scripturi. Pentru „ce se întâmplă după o aprobare” modifici
  datele **în memorie** (copie a `ActiveData`) și rulezi Engine-ul pe ele.
- Baza Docker locală (`.env.local`) are schema veche (lipsește `talents.gender`): **nu o folosi**.
  Datele bune sunt pe Neon (versiunea 8), citite read-only prin scripturile de mai jos.
- **Modelul local (Mac)**: nu testa niciodată cu prompt rece (`AGENTS.md` regula 17). Înainte de
  primul apel la model rulezi `--prepare` (mai jos) și aștepți `ready`. Nu schimba prompturile.
  Dacă `--prepare` nu dă `ready` în ~4 minute sau Mac-ul nu răspunde, te oprești și scrii asta în raport.
  Alți agenți folosesc același Mac în paralel: timpii tăi pot include coadă. Notează asta.
- Nu repara nimic. Totul se scrie în raport.
- Folosește numele din `docs/00-product/glossary.md` (Talent, Query, Opportunity, Anchor...).
- Raportul e în **română**, cu diacritice.

## 3. Rețeta de reproducere (verificată)

Din rădăcina repo-ului, în Bash:

```sh
# 0. O singură dată, înainte de apeluri la model: încălzește promptul Interpret (exact cel din producție)
npx tsx pregatire/explorare/tools/trace.ts --prepare

# 1. O conversație: fiecare argument e o tură; tura N primește ca `current` Query-ul turei N-1,
#    exact ca pagina Ask (src/app/app/page.tsx, submitQuestion)
npx tsx pregatire/explorare/tools/trace.ts "care 3 persoane s-ar potrivi pentru o serie nouă pe youtube de comedie" "se potrivesc împreună?" > pregatire/explorare/tools/out-x.txt 2>&1

# 2. Mai multe conversații dintr-un fișier JSON: [["q1","q2"],["altă conversație"]]
npx tsx pregatire/explorare/tools/trace.ts --file pregatire/explorare/tools/a-cazuri.json > pregatire/explorare/tools/out-a.txt 2>&1

# 3. Rezumat lizibil
python -I pregatire/explorare/tools/rezumat.py pregatire/explorare/tools/out-x.txt
```

Opțiuni: `--no-model` (doar regulile, fără model; spune „ar merge la model”), `--data seed`
(fișierele din `data/seed` în loc de Neon; **atenție**, promptul diferă de producție, deci nu-l
folosi cu modelul), `--full` (Query complet, nu doar câmpurile nedefault).

Ce arată pentru fiecare tură:
- `clientFollowUp`: continuarea a fost prinsă de parserul din client `src/components/followUp.ts`
  (al treilea strat de reguli; nu ajunge la server). Scriptul nu simulează mai departe acțiunea clientului.
- `preModelRoute`: prima regulă de server care a decis înainte de model (ordinea din
  `interpretCasting()` în `src/server/ai/interpret.ts`), sau `MODEL`.
- `modelCalls`: fiecare apel la model, cu timpul și textul brut (două apeluri = primul răspuns
  a fost respins de validare și s-a făcut retry).
- `refusedBy`: ce a transformat răspunsul în refuz după model (`checkScope`, `sameEpisodeLimit`,
  `outOfScope` scris de model sau de transformarea schemei).
- `query`: câmpurile Query-ului final diferite de default.
- `engine`: ce a calculat Engine-ul (intent, resultType, Anchor, top Opportunities cu scor,
  puncte pe componente, riscuri, necunoscute, câte sunt la egalitate pe primul loc, facts).

Scriptul e `pregatire/explorare/tools/trace.ts`. Poți scrie scripturi proprii după același model
(import direct din `src/`, date din Neon prin `readStore`). Pentru Engine fără model:
`answerQuery(query, { data, dataVersion }, today)` din `src/app/api/opportunities/answer.ts`
sau `runEngine` din `src/engine/engine.ts`.

Aplicația se poate porni cu `npm run dev:cloud` (Next.js pe localhost:3000, citește Neon). Dacă o
pornești, oprește-o la final (doar procesul pornit de tine). Ask nu scrie în Store; Edit da, deci
pe Edit nu trimiți nimic.

## 4. Ce am găsit deja în Faza 0 (verificat, nu mai reproduce)

Rulat pe Neon v8, 18 dec., cu promptul cald. Ieșirea completă: `pregatire/explorare/tools/out-sectiunea6.txt`.

1. „În ce proiecte au colaborat Smiley și Connect-R **și ce rol a avut fiecare**?” (cu Î): prinsă
   de `projectFactQuestion` dar întoarce **refuz `clarify`**: coada „și ce rol a avut fiecare”
   face ca `subjects()` să găsească 3 bucăți (`src/server/ai/interpretProjectFacts.ts`, `subjects`).
   Predarea spunea că primește răspuns factual: e adevărat doar fără coadă.
2. Aceeași fără „Î”: ajunge la model, care scrie `condition: and(history withTalentId Smiley,
   history withTalentId Connect-R)` = „cine a lucrat cu amândoi”, 28 de Talente.
   **Cauză structurală:** modelul nu poate scrie `projectFacts` deloc
   (`interpret.ts:35`, `queryInputSchema.omit({ ..., projectFacts: true, ... })`). Întrebările
   despre proiectele comune ale lui A și B există doar pe ruta regex.
3. „care 3 persoane ... serie nouă ... comedie”: modelul scrie `resultType: people, limit: 3`
   (contrar `ai.md`: „Three people who ...” fără Anchor = un grup de 3). 3 Talente, toate la 59.
4. Continuare „se potrivesc împreună?”: modelul face `refine` la `groups, groupSize 3` = căutare
   nouă de grupuri; primul răspuns respins, retry. 3 grupuri la egalitate (83). Query-ul nu are
   o formă pentru „evaluează exact selecția de pe ecran” (există doar `ideas` cu
   `additionalTalentIds` sau comenzile din `followUp.ts`).
5. „Am nevoie de cineva pentru o campanie de vară”: modelul scrie doar
   `projectType: brand_campaign`; „vară” dispare fără avertisment. Azi a ieșit **groups**
   (la Alex ieșise people): rezultat diferit pentru aceeași întrebare.
6. „Un featuring pentru MIRA, dar nu trap.”: azi **nu** e refuzată. Primul răspuns al modelului
   folosea un câmp inexistent (`excludeGenreIds`), retry-ul a trecut. 4 Talente la egalitate (84).
   Refuzul văzut de Alex nu e determinist: depinde de ce scrie modelul la retry.
7. „Pe ce piese apare Delia?”: `projectFactQuestion`, 5 credite. „Cine a fost invitat la Testul
   Poligraf de mai multe ori?”: model, `history min 2 roles guest`, 10 Talente (Alex a văzut 11).
8. „Fă-mi un plan de campanie.” și „cat costa inna”: `outsideScope` (regex, înainte de model).
9. CORECTAT (agentul D, verificat de sesiunea 1): `data/seed` și Neon v8 au **același conținut**.
   Hash-ul promptului diferea doar pentru că `readStore` sortează rândurile după id; seed-ul sortat
   dă promptul identic cu Neon (`tools/sinteza-seed-ordine.ts`). Tot folosește Neon cu modelul.
10. Trei straturi de reguli pe text: client (`followUp.ts`), server înainte de model
    (`interpretCasting`), server după model (schema `interpretedSchema` + `checkScope` etc.).

## 5. Formatul raportului

Fișierul tău: `pregatire/explorare/<litera>-<zona>.md` (ex. `a-intelegere.md`). **Scrie-l pe
bucăți**: creează-l imediat cu titlul, apoi adaugă fiecare problemă de îndată ce ai dovada. Dacă
sesiunea se oprește, ce e scris rămâne.

Pentru fiecare problemă:

```
### <Litera><n>. <titlu scurt>
- Simptom: ...
- Cauză: ...
- Dovadă: fișier:linie; întrebare reprodusă -> rezultat (comanda rulată)
- Cât de des: ...
- Direcția de reparare: ...
- Ce cod se poate șterge sau simplifica: ...
- Legătură cu ipotezele C1–C4 (predare secțiunea 8): confirmă / infirmă / nou
```

La final:
- `## Ce merge și trebuie păstrat` (listă scurtă, cu dovadă);
- `## Întrebări pentru om` (ce nu poți închide singur, cu recomandarea ta);
- `## Ce n-am apucat` (ca să poată relua altcineva).

Scurt și concret. Fără paragrafe de introducere. Dovada contează mai mult decât opinia.
