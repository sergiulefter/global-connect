import type { Language, Pitch } from "../../shared/api";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("’", "'");

// Punctuation, capitalization and diacritic changes alone are not new action.
export function sameDraftText(a: string, b: string) {
  const tokens = (s: string) => plain(s).match(/[\p{L}\p{N}]+/gu)?.join(" ");
  return tokens(a) === tokens(b);
}

// A platform change or a new title alone can leave a draft almost intact.
// Compare consecutive words so the same cast and format can freely recur.
function phrases(s: string) {
  const words = plain(s).match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < 3) return new Set([words.join(" ")]);
  return new Set(words.slice(2).map((_, i) => words.slice(i, i + 3).join(" ")));
}

export function repeatsIdea(draft: Pitch, previous: Pitch) {
  const title = (s: string) => plain(s).replace(/[^\p{L}\p{N}]/gu, "");
  if (title(draft.title) === title(previous.title)) return true;
  const before = phrases(previous.text);
  const after = phrases(draft.text);
  const overlap = [...after].filter((phrase) => before.has(phrase)).length;
  if (overlap >= 0.7 * Math.max(before.size, after.size)) return true;
  // Catch a rearrangement of the same distinctive words even if each
  // sentence has been paraphrased enough to break up the trigrams.
  const terms = (s: string) => new Set(plain(s).match(/[a-z]{5,}/g));
  const a = terms(previous.text), b = terms(draft.text);
  const shared = [...a].filter((term) => b.has(term)).length;
  return shared >= 8 && shared >= 0.85 * Math.max(a.size, b.size);
}

// Audience labels and recorded credits provide no charts or fan counts.
// Check both fields, leaving room for a crowd to participate in the idea.
export function popularityProblems(pitch: Pitch) {
  const following = /\b(?:[a-z]+'s|their|his|her) (?:[a-z]+ ){0,4}(?:following(?=[.,!?]|$)|followers|fan ?base|fans)\b/;
  const fans = /\b(?:urmaritorii|fanii) (?:sai|ei|lui|lor)\b|\bbaza (?:[a-z]+ ){0,2}de fani\b/;
  const audience = /\b(?:milioane de|millions of) (?:fani|fans|urmaritori|followers|views|vizualizari)\b/;
  const hits = /\b(?:hiturile|hiturilor|hituri|hitul|un hit|pies(?:a|e|ei|elor) (?:lor |sa |lui |ei )?de succes|succesul (?:piesei|videoclipului|colaborarii)|biggest hits?|(?:their|his|her|a|each other's|one another's) (?:smash )?hits?)\b/;
  const reputation = /\b(?:sold[- ]out (?:shows|concerts|tours)|award[- ]winning|platinum single|concerte sold[- ]out|recorduri de vizualizari|celebrele lor (?:piese|melodii))\b/;
  const charts = /\b(?:in topul clasamentelor|chart[- ]topping|topped the charts|(?:went|will go) viral|(?:a devenit|va deveni) virala?)\b/;
  if ([pitch.title, pitch.text].some((field) => {
    const s = plain(field);
    return [following, fans, audience, hits, charts, reputation].some((claim) => claim.test(s));
  })) return ["audience labels and credits do not establish popularity. Remove claims about followers, hits and success. Describe the action instead"];
  return [];
}

// Check only a named subject followed directly by a verb and an
// unambiguous feminine adjective. Never infer agreement from a stage name.
export function agreementProblem(text: string, name: string, gender?: string | null) {
  if (gender !== "male") return;
  const subject = plain(name.split(" (")[0]);
  const parts = plain(text).split(subject);
  if (parts.some((part, i) => i > 0 && !/[a-z]$/.test(parts[i - 1]) &&
      /^ (?:ramane|raspunde|este|pare) (?:serioasa|uimita|surprinsa|blocata|confuza)\b/.test(part))) {
    return "Verifică acordul pentru " + name + ". Folosește un verb simplu, fără adjectiv.";
  }
}

const adjectiveForms = [
  { un: "serios", o: "serioasă" }, { un: "amuzant", o: "amuzantă" }, { un: "absurd", o: "absurdă" },
  { un: "scurt", o: "scurtă" }, { un: "lung", o: "lungă" }, { un: "comic", o: "comică" },
];

function nounAgreementProblem(text: string) {
  // Limit agreement checks to unambiguous common nouns. A final vowel
  // alone cannot establish gender, especially for stage names.
  const feminine = /\b(un|o) (inregistrare|melodie|piesa|fotografie|scrisoare|poveste|scena|masa|camera|voce|intrebare|replica|imagine|provocare|idee|harta|cutie|usa)\b/g;
  const masculine = /\b(un|o) (monolog|mesaj|cantec|refren|spectacol|moment|microfon|ritm|bilet|ceas|sunet|obiect|semn|indiciu|scenariu|episod|videoclip)\b/g;
  for (const [noun, article] of [[masculine, "un"], [feminine, "o"]] as const) {
    for (const match of text.matchAll(noun)) {
      if (match[1] !== article) {
        return `Corectează articolul din „${match[0]}”. Folosește „${article}” și verifică diacriticele.`;
      }
      // A masculine form before "de" may be an adverb, as in "o replică absurd de bună".
      const rest = text.slice(match.index + match[0].length);
      const adjective = /^ ([a-z]+)\b/.exec(rest);
      if (!adjective || (article === "o" && rest.startsWith(adjective[0] + " de "))) continue;
      const other = article === "o" ? "un" : "o";
      const forms = adjectiveForms.find(pair => plain(pair[other]) === adjective[1]);
      if (forms) return `Verifică acordul cu „${match[2]}”. Folosește adjectivul „${forms[article]}”.`;
    }
  }
}

export function languageProblems(pitch: Pitch, language: Language) {
  const problems: string[] = [];
  const text = plain(pitch.text);
  const label = /(?:direct credits between these participants|platforms the idea may name|language to write in|selected projects|what speaks for the proposal|planned project type)\s*:/i;
  if (label.test(pitch.title) || label.test(pitch.text)) {
    problems.push("Remove copied brief labels and metadata. Write only the title and episode itself.");
  }
  // Long repeated lowercase words are usually a generation stutter.
  // Leave names, short emphatic repeats and punctuated dialogue alone.
  const repeated = /(?<!\p{L})(\p{Ll}{7,}) +\1(?!\p{L})/u;
  const doubledWord = repeated.exec(pitch.text) ?? repeated.exec(pitch.title);
  if (doubledWord) {
    problems.push(`Write "${doubledWord[1]}" only once in "${doubledWord[0]}".`);
  } else if (/\b(the|and|with|for|from|din|prin|pentru|intr-un|un|o|si|pe|de|la|in|cu) +\1\b/.test(text)) {
    problems.push("remove the duplicated word and check sentence structure");
  }
  // A generation can stutter inside a word. Match a repeated ending
  // after a stem, leaving short words and ordinary double letters alone.
  const stutter = /(?<!\p{L})\p{Ll}{3,}(\p{Ll}{3,6})\1(?!\p{L})/u;
  const word = stutter.exec(pitch.text)?.[0] ?? stutter.exec(pitch.title)?.[0];
  if (word) problems.push(`Correct the repeated ending in "${word}" or rephrase the sentence.`);
  if (/\b(?:pe de lataie|in the of|from the of|the a|of the the)\b/.test(plain(pitch.title))) {
    problems.push("Rewrite the title as a short natural phrase naming an object in the story.");
  }
  if (language === "en") {
    // A Romanian name or quoted Project title can occur in an English
    // sentence. Look for several distinct function words across the prose.
    const markers = new Set(text.match(/\b(?:aceasta|acest|pentru|despre|intr|care|este|langa|prin|din|cu|pe|si|sau)\b/g));
    if (markers.size >= 3 && !/\b(?:the|and|with|on|from|into|their|they|for|while)\b/.test(text)) {
      problems.push("Rewrite the title and text in English. Keep the original stage names and Project titles.");
    }
    return problems;
  }
  if (/\b(?:printr|intr)-un (?:casti|casca)\b/.test(text)) {
    problems.push("Scrie «în cască» sau «prin căști» și verifică acordul.");
  }
  if (/(?:^|[.!?] )Piesă se /.test(pitch.text)) problems.push("Scrie «Piesa se» sau folosește un verb activ.");
  if (/\bii da vina\b/.test(text)) problems.push("Scrie «dă vina pe» urmat de numele celui acuzat.");
  for (const field of [pitch.title, pitch.text]) {
    const s = plain(field);
    const agreement = nounAgreementProblem(s);
    if (agreement) problems.push(agreement);
    // Only check a direct object named in the same clause. "Îi întrerup"
    // on its own can refer to several guests, and "îi aruncă" can be dative.
    const object = /(?<!\p{L})[îi]i ((?:las[ăa]|surprind|surprinde|[îi]ntrerup|[îi]ntrerupe|[îi]ntreab[ăa]) pe (?:gazde|invitate|fete|concurente))\b/iu.exec(field.normalize("NFC"));
    if (object) {
      // The retry sees the brief and the earlier accepted draft, not the
      // rejected draft. A general replacement can damage a valid dative.
      problems.push(`Doar în expresia „${object[0]}” scrie „le ${object[1]}”. Păstrează celelalte pronume și aplică modificarea cerută.`);
    }
    if (/\bhost-?ii\b/.test(s)) {
      problems.push("Scrie „gazdele” în loc de „hostii” și păstrează acțiunea în română firească.");
    }
    if (/\b(?:inter+upt|intrerupt)i(?:e|i(?:le|lor)?)\b/.test(s)) {
      problems.push("Scrie „întrerupere” sau „întreruperi” ori folosește verbul „a întrerupe”.");
    }
    if (/\b(?:arunca|ofera|trimite|trimit|primeste|primesc) constand in\b/.test(s)) {
      problems.push("Lipsește obiectul înainte de „constând în”. Rescrie cu un verb direct și spune cine face ce.");
    }
  }
  if ([pitch.title, pitch.text].some((s) =>
    /\b(?:liniile traseu|cu farsa in mana|pierde sfida|reclameaza|cu tot lumea|pune imediat baga|scuza este dezamagita|imbruscat\w*|neatentat\w*|un ecrane|unui stanca|o malta de nisip|versoala|beatbox-are|serioz(?:ios)?|rasoace|acompaniamantul|meio-tempo|unei mesaje|studio-ul|studiou|reinterpreta{2,}za|improvriz[a-z]*|pe escenario|(?:instrument|duet|concert|moment) acoustic|elemente de act)\b/.test(plain(s)))) {
    problems.push("Verifică ortografia și acordurile. Scrie în română firească, folosind forme precum «studioul», «reinterpretează» și «pe scenă».");
  }
  return problems;
}
