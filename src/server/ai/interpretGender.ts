import type { ActiveData } from "../../shared/activeData";
import { leaves, type Condition } from "../../shared/condition";
import type { Query, QueryInput } from "../../shared/query";
import { hasWords, plain } from "./interpretEvidence";
import { talentMentions } from "./interpretNames";

// Validate the model's evidence, never add a filter from the words alone.
// Generic nouns such as "artiști" and "people" support neither value.
const evidence = {
  female: /^(?:female|women|woman|girls?|femeie|femei(?:le)?|fata|fete(?:le)?|feminin(?:a|e)?|artista|artiste(?:le)?|cantareata|cantarete(?:le)?|interpreta|interprete(?:le)?|actrita|actrite(?:le)?|actress(?:es)?|creatoare(?:le)?|influencerita|influencerite(?:le)?|invitata|invitate(?:le)?|prezentatoare(?:le)?|producatoare(?:le)?)$/,
  non_binary: /^(?:nonbinary|nonbinar(?:a|i|e)?)$/,
  male: /^(?:male|men|man|boys?|barbat(?:i|ii|ul)?|baiat(?:i|ii|ul)?|masculin(?:a|e)?)$/,
};

export const gendered = (c: Condition) => leaves(c).some((leaf) => "field" in leaf && leaf.field === "gender");

export function genderSupported(question: string, word: string | undefined, fields: QueryInput, data: ActiveData, previous?: Query) {
  const values = (c?: Condition | null) => c ? leaves(c).flatMap((leaf) =>
    "field" in leaf && leaf.field === "gender" ? [leaf.value] : []) : [];
  const pairs = [
    [fields.condition, previous?.condition],
    ...(fields.positions ?? []).map((c, i) => [c, previous?.positions[i]]),
    ...(fields.groupConditions ?? []).map((r, i) => [r.condition, previous?.groupConditions[i]?.condition]),
  ];
  const added = pairs.flatMap(([next, before]) => values(next).filter((value) => !values(before).includes(value)));
  if (!added.length) return true;
  if (!word) return false;
  const text = talentMentions(question, data).rest;
  const proof = plain(word);
  if (!hasWords(text, proof)) return false;
  const tokens = proof.split(/\s+/);
  return added.every((value) => (value === "female" || value === "male" || value === "non_binary") &&
    tokens.some((part) => evidence[value].test(part)));
}
