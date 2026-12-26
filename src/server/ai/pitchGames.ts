// Suggest a rule that can be tested on camera. The cast and the team’s
// requirements always take precedence. No personal anecdotes are supplied.
export const games = {
  prediction: {
    ro: "Pe bilet scrie „mai zi o dată”. Cine a scris biletul șoptește intenționat ceva de neînțeles. Celălalt întreabă imediat „Ce? Mai zi o dată!”. Abia atunci vedem biletul.",
    en: "Predict a phrase on a hidden note. Try to make the other person say it without saying it first. Show the exact words and how they slip out.",
  },
  complaint: {
    ro: "Unul sună să reclame ceva absurd, altul răspunde foarte serios la telefon. Pierde cine râde primul. De exemplu „Mi-a venit pizza fără felii!” și răspunsul „Ați încercat să o tăiați?”. Dă schimbul de replici.",
    en: "One calls in a ridiculous complaint. Another handles it completely deadpan. First to laugh loses. Give the complaint and the exact reply that breaks the caller.",
  },
  excuse: {
    ro: "Unul întârzie la filmare și inventează o scuză. Ceilalți îi cer o dovadă pe care ar trebui s-o aibă pe telefon. Pretinde că e blocat în trafic. Trimite poza cu ambuteiajul, dar uită să taie data de anul trecut. Include data veche ca dovadă, fără cifre.",
    en: "One claims to be stuck in traffic. The photo offered as proof has a timestamp from last year. Show who spots it.",
  },
  blind: {
    ro: "Unul înregistrează aceeași replică banală de două ori, o dată sincer și o dată la mișto. Restul ascultă fără imagine și pariază pe varianta sinceră. De exemplu, la „ce bine arată!” aflăm că într-un caz privea un tort, în celălalt o pizza arsă. Dă replica și ambele imagini.",
    en: "Record the same everyday line twice, once sincerely and once sarcastically. Guess which is sincere from audio alone. Reveal the two images behind “that looks great”, a birthday cake and a burnt pizza.",
  },
  replay: {
    ro: "Oprește înregistrarea unui joc video cu o secundă înainte de o gafă. Fiecare dă vina pe altcineva. Repornesc cu sunet și aud cine a dat indicația greșită. De exemplu, pe terenul de fotbal virtual unul strigă „pasează înapoi!” și provoacă un autogol. Include comanda și consecința.",
    en: "Freeze a match replay a second before a blunder. They blame each other until the audio reveals who gave the wrong order. The player who denied giving the order is caught shouting “pass it back!” just before an own goal. Include the exact command and outcome.",
  },
  lose: {
    ro: "Într-o cursă virtuală, fiecare primește în secret aceeași misiune, să termine pe ultimul loc. Nimeni nu știe ce a primit celălalt. Chiar înainte de sosire, unul frânează, iar celălalt dă înapoi. Cum se prind că au aceeași misiune?",
    en: "In a racing game each player secretly gets the same mission, finish last. Neither knows the other's task. Show the standoff a metre from the finish.",
  },
  alibi: {
    ro: "Doi inventează un alibi pentru o întârziere la filmare, apoi sunt întrebați separat. Al treilea îi prinde cu o întrebare simplă, de exemplu ce culoare avea taxiul. Unul zice alb, celălalt galben. Dă două răspunsuri care se bat cap în cap.",
    en: "Two agree on an excuse for missing the shoot and are questioned separately. The third catches them with one tiny question like which side of the taxi they got into. Give the conflicting answers.",
  },
  dub: {
    ro: "Unul filmează o reacție mută. Ceilalți doi inventează separat ce veste a primit și dublează clipul. Reacția pare dramatică, dar la final vedem că doar i-a anulat cineva comanda de mâncare. Arată cele două versiuni.",
    en: "Two players dub the same silent reaction clip with rival guesses about the news the third just received. Show both versions before revealing the actual news, like a cancelled food order.",
  },
  lyrics: {
    ro: "Unul scrie două versuri, unul pentru o piesă și unul în glumă. Altul trebuie să ghicească pe care l-ar păstra. Alege gluma și cere s-o folosească la refren. Inventează versul în glumă și citează-l.",
    en: "A songwriter brings one sincere line and one deliberate joke. Another player has to pick the keeper. What happens when they passionately defend the joke? Invent the line.",
  },
} as const;

export const alternatives: Partial<Record<keyof typeof games, Record<"ro" | "en", string>>> = {
  blind: {
    ro: "Unul spune «Mi-a fost dor de tine» de două ori. Celălalt ghicește după voce când vorbește cu un cățel și când vorbește cu o pizza. Reiau ambele cadre cu imagine.",
    en: "Record “I missed you” twice. Guess from the voice alone which take was addressed to a puppy and which to a pizza. Replay both with video.",
  },
  alibi: {
    ro: "Doi spun că au întârziat fiindcă au făcut pană. Al treilea îi întreabă separat ce roată au schimbat. Unul arată spre stânga, celălalt spre dreapta.",
    en: "Two blame a flat tyre for being late. Ask them separately which tyre they changed. One points left, the other right.",
  },
  prediction: {
    ro: "Pe bilet scrie «nu se pune». Ca să provoace exact replica, cel care a scris-o încearcă să câștige o rundă de piatră, hârtie, foarfecă arătând ambele mâini. Deschide biletul când aude protestul.",
    en: "The hidden prediction says “that doesn’t count”. The writer plays both hands at rock paper scissors to bait that exact protest. Show the note.",
  },
  complaint: {
    ro: "Unul sună la recepție și spune că nu poate ieși din cameră. O ușă duce în baie, iar pe cealaltă scrie «Nu deranjați». Celălalt răspunde fără să râdă «Aveți voie să vă deranjați singur».",
    en: "Call reception to complain about being locked in. One door leads to the bathroom and the other says Do Not Disturb. Whoever handles the call must keep a straight face.",
  },
  replay: {
    ro: "Se ceartă pe o fază dintr-un joc video. Cine a spus că podul e sigur? Repornesc cu sunet și aud «treci liniștit» chiar când podul se rupe sub personaj. Include replica.",
    en: "Who said the bridge was safe? Unmute the game replay. We hear “go ahead, it's safe” as the bridge collapses under the character. Include the line.",
  },
  excuse: {
    ro: "Scuza pentru întârzierea la filmare e că liftul s-a blocat. Cine întârzie trimite un clip drept dovadă, dar se aude «parter» și se deschid ușile. Păstrează acest sunet.",
    en: "Someone is late and claims to be stuck in a lift. A video offered as proof ends with the lift announcing the ground floor and the doors opening.",
  },
};
