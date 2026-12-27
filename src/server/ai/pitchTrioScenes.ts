import type { Scene } from "./pitchGames";

export const trios: Scene[] = [
  {
    parts: ["songwriting", "songwriting", "songwriting"],
    signals: [/scriso|letter/, /titlu|title|destinatar|address/],
    details: [["unui încărcător pierdut", "a missing phone charger"], ["ultimului autobuz", "the last bus"]],
    ro: (x, a, b, c) => `${a} scrie începutul unei scrisori de dragoste. ${b} vede doar ultima frază și scrie finalul. ${c} alege în secret destinatarul. Abia după lectura dramatică, ${c} arată titlul. Scrisoarea îi este adresată ${x}.`,
    en: (x, a, b, c) => `${a} writes the opening of a love letter. ${b} sees just the last sentence and writes the ending. ${c} secretly picks the addressee. Only after the dramatic reading does ${c} reveal the title. The letter was addressed to ${x}.`,
  },
  {
    parts: ["gaming_content", "gaming_content", "gaming_content"],
    signals: [/harta|map/, /capcana|trap|scurtatura|shortcut/],
    details: [["tunel", "tunnel"], ["pod", "bridge"], ["garaj", "garage"]],
    ro: (x, a, b, c) => `${a} construiește o capcană pe o hartă de joc, la intrarea în ${x}. ${b} descoperă o scurtătură. ${c} mută linia de sosire la capătul scurtăturii. ${a} cade în propria capcană.`,
    en: (x, a, b, c) => `${a} builds a trap by a ${x} on a game map. ${b} spots a shortcut. ${c} secretly moves the finish line so ${a} springs their own trap.`,
  },
  {
    parts: ["gaming_content", "interviewing", null],
    signals: [/intervi|intreb|question/, /apasa pauz|pause the game|pauses the game|pauza in joc/],
    details: [["un salt", "a jump"], ["o depășire", "an overtake"]],
    ro: (x, a, b, c) => `${a} încearcă ${x} într-un joc. ${b} pune o întrebare chiar înainte de manevră. La fiecare pauză în răspuns, ${c} apasă pauză în joc. ${a} tace intenționat ca să studieze traseul, apoi reia răspunsul și trece de obstacol.`,
    en: (x, a, b, c) => `${b} interviews ${a} during a game. Every pause in the answer lets ${c} pause the game. Show how ${a} deliberately uses a pause to pull off ${x}.`,
  },
  {
    parts: ["storytelling", "reality_race", "challenges"],
    signals: [/traseu|route/, /indic|clue/],
    details: [["un dulap", "a cupboard"], ["un fotoliu", "an armchair"]],
    ro: (x, a, b, c) => `${a} inventează indicii pentru un traseu prin studio. ${b} citește primul indiciu. ${c} mută pe ascuns linia de sosire după ${x}, chiar la plecare. ${b} vede panglica în oglindă și face un pas înapoi peste linie.`,
    en: (x, a, b, c) => `${a} designs clues for a route through the studio. ${c} moves the finish behind ${x} at the start. Show how ${b} spots the trick and wins without leaving the room.`,
  },
  {
    parts: ["gaming_content", "challenges", null],
    signals: [/volan|steer/, /pedal|acceler|fran|brak/],
    details: [["o parcare laterală", "parallel parking"], ["o parcare pe gheață", "parking on ice"]],
    ro: (x, a, b, c) => `Într-un simulator, ${a} are doar volanul, ${b} are pedalele. ${c} le cere ${x}, apoi întoarce monitorul spre sine. Doar ${c} vede jocul și dă indicații prin gesturi. Când ${c} ridică degetul mare, vedem mașina parcată perfect, dar pe plafon.`,
    en: (x, a, b, c) => `In a simulator ${a} steers and ${b} controls the pedals. ${c} sets a challenge, ${x}, then turns the monitor away from both drivers and directs them with gestures. At the thumbs-up, reveal a perfectly parked car, upside down.`,
  },
  {
    parts: ["auto_content", "improvisation", null],
    signals: [/masin|portbagaj|car\b|trunk/, /dotar|option|feature|vanz|sell/],
    details: [["un uscător de păr", "a hairdryer"], ["o umbrelă", "an umbrella"]],
    ro: (x, a, b, c) => `${a} prezintă o mașină parcată. ${c} ascunde în portbagaj ${x}. ${b} improvizează pe loc o explicație ca să vândă obiectul drept dotare de lux. ${a} cere o demonstrație. În loc de climatizare, ${b} oferă obiectul prin geamul deschis.`,
    en: (x, a, b, c) => `${a} reviews a parked car. ${c} plants ${x} in the trunk. ${b} tries to sell it as a luxury feature. ${a} insists on a demo. Show the result.`,
  },
  {
    parts: ["standup", "standup", null],
    signals: [/poant|punchline/, /inceput|setup|opening/],
    details: [["la dentist", "at the dentist"], ["la o nuntă", "at a wedding"]],
    ro: (x, a, b, c) => `${a} începe o glumă despre ce se întâmplă ${x}. ${b} inventează poanta fără să audă începutul. ${c} schimbă un singur cuvânt din început ca să salveze gluma. În loc de „invitat”, scrie „suspect”, iar ${a} cere un avocat.`,
    en: (x, a, b, c) => `${a} writes a joke set ${x}. ${b} writes the punchline without hearing the setup. ${c} changes one word of the opening to rescue it. Give the repaired joke.`,
  },
];
