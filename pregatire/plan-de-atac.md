# Planul de atac până la HACKSTAGE

Direcția generală pentru echipă, de azi (8 dec.) până sâmbătă dimineață. Nu e un program pe ore,
ci ce e de făcut, în ce ordine și de ce. Accentul e pe partea de cod (Alex Opriș și Sergiu).

---

## 1. Ce urmărim săptămâna asta

> **Actualizare 9 dec.:** scopul prototipului s-a restrâns la ce e riscant (setup, motor, model, date). Planul după care lucrăm e `pregatire/plan-prototip.md`, pe branch-ul `prototip`; secțiunile 1 și 8 de aici nu mai sunt la zi.

Sâmbătă avem 12 ore. Nu vrem să gândim acolo, vrem doar să executăm. Pentru asta construim acasă
un **prototip** al aplicației, pe același stack ca în docs, într-un repo separat, pe care apoi îl
aruncăm. La concurs pornim un repo nou, doar cu docs.

Prototipul nu trebuie să fie frumos sau complet. Trebuie să ne răspundă la întrebări:
- merge planul din docs așa cum e scris, sau are găuri?
- cât durează fiecare bucată cu agenții noștri, deci ce tăiem sâmbătă?
- cât de bine răspunde modelul local și cât de repede?
- cum arată interfața, ca s-o știm dinainte?
- unde ne împiedicăm la integrare (frontend ↔ backend ↔ model)?

Tot ce învățăm se întoarce în **docs** și într-o **listă de lecții** pentru sâmbătă.

**Scopul prototipului:** drumul din `demo-script.md` (întrebare → carduri → detaliu → schimbare
aprobată → rezultate noi → grupuri → AI oprit), plus pornirea de la un talent.
Restul (ancorele Genre și Segment, paginile Project și Brand, engleza, mobilul) e mecanic. Iese și sâmbătă fără repetiție.

---

## 2. Cum arată aplicația, pe scurt

    Browser (ecranele)
        │  doar fetch către /api/...
        ▼
    API (Next.js, același proiect)
        ├── Motorul        funcții pure: Query + toate datele + data de azi → carduri ordonate
        ├── Baza de date   PostgreSQL în Docker: datele aprobate + Proposals
        └── Clientul AI    un singur modul: Interpret, Extract, Pitch → model local (Mac Studio) sau hosted

Două lucruri de ținut minte:
1. **Query-ul** e contractul central. Întrebarea în limbaj natural și filtrele produc același obiect.
   Motorul primește doar Query-ul.
2. **AI-ul nu alege oameni.** Doar traduce întrebarea în Query, textul în Proposals și scrie pitch-ul.

---

## 3. Backend

### Baza de date
- PostgreSQL în Docker, cu Drizzle ca strat de acces. Exact ca în docs, ca să repetăm și setup-ul.
  Setup-ul e locul unde se pierde ușor o oră sâmbătă dimineață, din cauza Docker-ului, a variabilelor
  de mediu sau a versiunilor.
- **Ideea tehnică importantă:** datele sunt mici (zeci de talente, zeci de proiecte). Deci la fiecare
  căutare **citești tot din bază într-o singură trecere, în memorie, și dai totul motorului**. Fără
  interogări SQL complicate, fără „graph database”, fără SQL recursiv. Motorul calculează legăturile
  în memorie, în milisecunde. Așa rămâne și testabil fără bază de date.
- **Seed cu validare:** la încărcarea datelor, fiecare fișier e verificat cu Zod (câmpuri, valori permise,
  id-uri care există). Plus regulile de graf: nimic orfan, totul conectat. Asta prinde erorile din date
  înainte să apară ca rezultate ciudate.
- **Proposals:** aprobarea se face într-o tranzacție: aplici schimbarea, marchezi Proposal-ul,
  crești `data_version`. Ori se întâmplă toate, ori niciuna.

### API
Endpoint-urile din `api.md`: meta, opportunities, paginile, proposals, cele trei de AI, status.
Fiecare validează intrarea cu Zod. Schemele comune (Query, Opportunity, Proposal) se scriu **primele**
și apoi nu se mai schimbă fără acordul amândurora. Ele sunt granița dintre voi doi.

---

## 4. Motorul (algoritmul)

Algoritmul e deja specificat complet în `engine.md`. Nu e machine learning, e un **scor explicabil**:

1. **Target:** din ancoră (de ex. seria) se construiește „ce căutăm”: genuri, public, skill-uri, roluri, buget.
2. **Candidați:** pornești de la toți oamenii și scoți pe cine nu se potrivește: filtre, indisponibili,
   exclusivitate cu concurența, restricții. Numeri câți ai scos de fiecare fel.
3. **Oportunități:** fie câte un om, fie grupuri de 2–3.
4. **Scor din 8 componente**, total 100: public 25, legătură 20, skill-uri 15, roluri 15, gen 10,
   experiență 5, platformă 5, intern 5.
5. **Explicații:** motivele, drumul de legătură, publicul nou, riscurile, ce nu se știe.
6. **Sortare** după scor, apoi după id, ca rezultatul să fie mereu identic.

### Ce trebuie să știi tehnic

- **Similaritatea între liste** (genuri, public) se face cu **Jaccard**: elemente comune împărțit la
  elemente totale. Ex.: {pop, comedie} și {pop, dance} → 1 comun din 3 total = 0,33. Se implementează cu `Set`.
- **„Cât de legați sunt doi oameni”** e o problemă de graf. Nodurile sunt oamenii, iar o muchie înseamnă
  „au fost pe același proiect”. Ne interesează doar distanța 1 (au lucrat împreună) sau 2 (au un colaborator comun). Deci:
  - construiești o singură dată, la fiecare căutare, o hartă `om → mulțimea colaboratorilor lui`;
  - distanța 1: B e în mulțimea lui A;
  - distanța 2: mulțimile lui A și B au un element comun (intersecție).

  Nu ai nevoie de BFS general sau de algoritmi de drum minim: două căutări în mulțimi și gata.
- **Grupurile de 3** înseamnă toate combinațiile. La 40 de oameni sunt ~9.900 de grupuri, la 60 ~34.000.
  Pare mult, dar pentru un laptop e nimic. **Forța brută e soluția corectă aici.**
  Ca să fie și mai rapid:
  - aplici filtrele înainte de combinații;
  - **calculezi o singură dată scorul fiecărei perechi** și îl refolosești, pentru că scorul unui grup
    e media scorurilor perechilor din el.
- **Determinism:** fără `Date.now()` în motor (data vine ca argument), sortare cu departajare clară.
  Atenție la rotunjiri cu zecimale (ex. 0,6 × 20 iese 12,000000000000002). Cele două exemple de calcul
  din `engine.md` devin teste și prind exact genul ăsta de greșeli.
- **Ordinea corectă de lucru:** întâi testele cu cele două exemple din `engine.md` (scor 67 și 78), apoi
  codul, până trec. Abia apoi restul ramurilor.

### Găurile cunoscute din spec (de verificat în proto, apoi de corectat în docs)
- Cu ancoră Project, sunt excluși doar oamenii de pe serie (gazda), nu și invitații din episoadele ei.
- **Foștii invitați ai seriei:** e nevoie de o regulă implicită. Propunerea: excluși implicit, cu un filtru „include-i”.
- **Experiența:** invitații apar pe `episode`, nu pe `video_series`, deci `experience` iese ~0 pentru toți.
  Propunerea: un episod contează ca experiență pentru tipul seriei din care face parte.
- Persona nu intră în scor. Verificăm doar dacă perechile ies „plate”. Dacă da, notăm, nu construim.

### Cum facem rezultatele cu adevărat bune (de testat în proto)
1. **Regulile din industrie, de la Alex Puiu:** ce face o combinație bună: ce perechi
   merg la un format „X vs. Y”, ce complementarități contează (comic + serios, nume mare + nume în
   creștere etc.) și ce ar trebui să returneze motorul pentru fiecare tip de întrebare. Le transformăm
   în componente de scor și verificăm în proto dacă schimbă rezultatele în bine.
2. **AI-ul ca judecător pe o listă scurtă.** Motorul dă o listă mai mare (~20–30), modelul alege
   și ordonează cele mai interesante combinații sau propune 2–3 proprii, pe care motorul le validează
   și le scorează. De aici poate porni și direcția creativă (pitch-ul).
   - Lista trebuie să fie suficient de mare ca modelul să aibă din ce alege. Dar o listă prea lungă
     face promptul lent pe modelul local, iar modelele judecă mai prost listele lungi. Mărimea bună
     se măsoară în proto.
   - Modelul vede doar ce e în date (bio, persona, descrieri). Calitatea judecății depinde de cât
     de bogate sunt acele câmpuri.
   - Ar fi al 4-lea job AI, deci încalcă „exact 3 joburi” din docs. E decizie de echipă, după test.

### Despre „rezultate mai bune”
Un algoritm mai deștept nu salvează date slabe. **Calitatea vine din date**: dacă setul de date
public are destule legături reale (producători comuni, oameni din divizii diferite care nu au
lucrat împreună), motorul scoate lucruri interesante. Testul real: Alex Puiu se uită la primele 5
rezultate și spune dacă un om din industrie le-ar considera rezonabile.

---

## 5. AI-ul

Trei joburi, toate cu același tipar: prompt cu listele din bază → modelul răspunde JSON → validare cu
Zod → la greșeală, încă o încercare cu erorile atașate → altfel, mesaj de eroare și aplicația merge mai departe.

### Ce trebuie să știi tehnic
- **JSON garantat:** multe servere locale (llama.cpp, LM Studio, vLLM) pot forța modelul să răspundă
  doar JSON valid după o schemă (`response_format` / grammar). Merită încercat în proto. Dacă merge,
  aproape elimină erorile de format. Docs nu-l menționează acum, deci e de adăugat dacă se dovedește util.
- **Viteză:** modelele care „gândesc” (cu `<think>`) sunt lente. Pentru Interpret (ținta e sub 4 s)
  probabil e nevoie de un model sau un mod fără gândire. Se măsoară, nu se ghicește.
- **Cache de prompt:** serverele locale refolosesc începutul unui prompt dacă e identic. Deci pui
  **partea fixă (instrucțiuni, liste) la început și întrebarea la final**. A doua întrebare iese mult mai repede.
- **Datele calendaristice:** modelul nu calculează date, copiază dintr-un tabel gata făcut („luna
  viitoare = 1–31 ian. 2027”). E deja în docs și e o idee bună.
- **Iterarea pe rezultate** (agreată, forma încă nedecisă). Propunerea de încercat:
  - Interpret primește Query-ul curent + textul nou („fără externi”);
  - un buton „Nu acesta” pe card, fără AI;
  - „Regenerează” pe Pitch, cu un câmp opțional „menționează…”.

  Totul rămâne în cele trei joburi.

### Infrastructura modelului
- Server de model pe Mac Studio, pornit automat după restart, fără sleep.
- Tunel spre laptop, **testat de pe hotspot de telefon**, nu din rețeaua de acasă.
- Model hosted de rezervă, cu cheia testată.
- Cine e acasă dacă trebuie repornit ceva.
- Setul de test din `models.md` (întrebări cu răspunsul așteptat), cu **oamenii și proiectele din setul nostru de date**, plus
  întrebări de rafinare. Testarea se face de mână, în fereastra serverului de model.

---

## 6. Frontend

Ecranele din prototip: **Ask** (Composer, chips, filtre, carduri), **panoul de card**, **Edit**
(propui, aprobi, istoric), **pagina Talent** (cu „Find people for this”) și **AI Switch**.

### Ce trebuie să știi tehnic
- **Începi fără backend:** câteva fișiere JSON fixe, scrise exact după `api.md`, și construiești
  ecranele pe ele. Când API-ul e gata, schimbi sursa. Sâmbătă se lucrează la fel, deci asta e și repetiția.
- **O singură sursă de adevăr: Query-ul.** Filtrele îl modifică, chips-urile sunt doar „câmpurile
  care diferă de valoarea implicită”, iar rezultatele sunt „Query-ul trimis la API”. Nu ține stări
  paralele pentru filtre și chips, pentru că așa apar bug-urile.
- **Debounce + anulare:** când filtrele se schimbă repede, aștepți 150 ms, apoi trimiți cererea și
  **anulezi cererea veche** (`AbortController`). Altfel un răspuns vechi poate suprascrie unul nou.
  E un bug clasic.
- **Textele prin `t()` de la început,** chiar dacă în proto e doar română. Să muți textele mai târziu
  e scump. Să le scrii direct prin `t()` e gratis.
- **Culorile și fonturile** se definesc o singură dată în tema Tailwind, după `design-system.md`.
  Fă capturi de ecran la ce iese bine: sunt referința ta vizuală pentru sâmbătă.
- Mobilul și engleza nu intră în proto.

---

## 7. Datele

Organizatorii au confirmat în scris (8 dec.) că putem folosi informații publice. Deci:
- **oamenii, diviziile și proiectele sunt reale**, doar din informații publice, verificabile;
- **brandurile sunt fictive** (regula 9.1), deci și campaniile și exclusivitățile;
- **câmpurile care nu sunt publice** (onorarii, bugete, disponibilitate etc.) sunt goale sau
  **valori demonstrative**, iar prezentarea spune asta. Care anume, plus dacă avem restricții,
  decide echipa cu Alex Puiu;
- **niciun fapt public nu se inventează** ca să iasă demo-ul. Distribuția demo-ului (seria, invitatul
  cel mai bun, producătorul comun, cineva extern) se **caută** în datele reale. Dacă nu există, se
  schimbă scenariul.

Rolul lui Alex Puiu: strânge datele cu AI (căutare web, nu script de scraping), verifică fiecare
fapt după sursă și completează valorile demonstrative. Validatorul de seed îi spune
ce e greșit tehnic. Pentru prototip se poate porni cu un set mai mic, apoi se completează.

Detaliile sunt în docs, pe branch-ul `date-reale-publice` (`dataset-template.md`).

---

## 8. În ce ordine

> **Actualizare 9 dec.:** scopul prototipului s-a restrâns la ce e riscant (setup, motor, model, date). Planul după care lucrăm e `pregatire/plan-prototip.md`, pe branch-ul `prototip`; secțiunile 1 și 8 de aici nu mai sunt la zi.

Fără ore, doar dependențe:

1. **Pornire:**
   - Docker pe ambele laptopuri;
   - repo-ul de proto;
   - discuția voastră despre găurile din spec și forma iterării;
   - întrebările către organizatori;
   - serverul de model pornit.
2. **În paralel:**
   - backend: scheme comune → bază + seed → motor (cu testele) → API → clientul AI;
   - frontend: temă și componente → ecranul Ask pe JSON fix → panoul de card → Edit;
   - Alex Puiu: regulile din industrie, datele, apoi întrebările de test.
3. **Integrare,** cât mai devreme, chiar și cu backend incomplet. Rulați drumul demo-ului împreună.
   Acolo apar problemele reale: câmpuri care nu se potrivesc, viteze, erori de model.
4. **Ce lipsește:** Pitch, iterarea, pagina Talent, AI Switch. Măsurați modelul pe setul de test.
5. **Închidere:**
   - lecțiile intră în docs;
   - ordinea de tăiere confirmată cu timpii reali;
   - Alex Puiu rulează demo-ul singur;
   - stabiliți cine construiește ce sâmbătă, în ce ordine.

---

## 9. Rolurile

| | Ce face | De ce |
|---|---|---|
| **Sergiu și Alex Opriș** | Tot codul: backend, motor, AI, frontend, modelul și tunelul, corecturile în docs. Vă împărțiți bucățile între voi | Partea tehnică |
| **Alex Puiu** (producătorul) | Regulile din industrie pentru scor (ce face o combinație bună, ce trebuie să returneze motorul), setul de date real (cu AI, verificat după surse), întrebările de test pentru model, judecă Pitch-urile în română și rezultatele („are sens?”), pitch-ul și slide-urile, conduce demo-ul | Nu cere cod; folosește ce știe despre industrie |

---

## 10. Restul pregătirii (în afară de prototip)

- **Întrebări către organizatori:** datele publice sunt permise (răspuns în scris, 8 dec.). Încă fără
  răspuns: se pot pregăti datele dinainte? ne dau ei un set de date?
- **Corecturile în docs:**
  - motivul de la brief §2.3 (locația e deschisă non-stop);
  - componența echipei;
  - iterarea, foștii invitați, experiența;
  - pornirea de la un talent ca pas în demo;
  - lecțiile din proto.
- **Unelte:** Antigravity păstrat pentru sâmbătă, o unealtă de rezervă testată, consumul de cotă urmărit zilnic.
- **Pitch-ul și slide-urile:** Alex Puiu, ajutat de voi doi. Unghiul: serviciu pentru artiști, talente și
  clienți (Impactul, 30%), echipa care îl poate implementa pe datele lor.
- **Video de rezervă:** doar planul acum, se înregistrează duminică dimineață.
- **Înainte de plecare:** checklist-ul din `models.md` (server, sleep, tunel, cheie, cineva acasă).

---

## 11. Ce trebuie să știm vineri seara

1. Drumul demo-ului a mers cap-coadă pe prototip.
2. Știm cât durează fiecare bucată, deci știm ce tăiem sâmbătă.
3. Docs sunt corectate cu tot ce am descoperit.
4. Modelul local e ales, cu viteză măsurată; fallback-ul hosted e testat.
5. Interfața e decisă vizual.
6. Fiecare știe ce construiește sâmbătă și în ce ordine.
7. Alex Puiu a condus demo-ul singur.

---

## 12. Unde vă ajut eu (Claude)

- Explic orice bucată tehnică necunoscută, înainte să fie construită.
- Verific motorul față de `engine.md` și API-ul față de `api.md`.
- Proiectăm prompturile pentru cele trei joburi AI.
- Debugging când ceva nu merge după două încercări.
- La final: lista de lecții și corecturile pentru docs.
