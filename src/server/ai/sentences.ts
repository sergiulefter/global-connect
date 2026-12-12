import type { Language } from "../../shared/api";

// Counting the sentences of a model text: a Pitch has 2 or 3, the reason of
// an extracted change has one (docs/01-architecture/ai.md).

/** Abbreviations that are never the end of a sentence, so their full stop is not one either. */
const ABBREVIATIONS = /(?<![\p{L}\p{N}])(vs|feat|ft|nr|dl|dna|dr|mr|mrs|ms|e\.g|i\.e|de ex)\./giu;

/**
 * How many sentences a text has, as `Intl.Segmenter` cuts it: a closing
 * quotation mark after the full stop still ends the sentence, and a full
 * stop followed by a small letter ("etc. și") does not. What the segmenter
 * cannot know is taken out first. A name is one word, whatever is in it:
 * "IONUT RUSU vs. GEORGE TANASE" does not end a sentence in the middle. A
 * number is one capital letter, so that a sentence may begin with one.
 */
export function sentenceCount(text: string, names: string[], language: Language): number {
  let plain = text;
  for (const name of [...names].sort((a, b) => b.length - a.length)) plain = plain.replaceAll(name, "Name");
  plain = plain.replace(ABBREVIATIONS, "$1").replaceAll("\u2026", ".").replace(/\d+/g, "N");
  const parts = new Intl.Segmenter(language, { granularity: "sentence" }).segment(plain);
  return [...parts].filter((part) => /[\p{L}\p{N}]/u.test(part.segment)).length;
}
