import { expect, it } from "vitest";
import { fillQueryDefaults } from "../shared/query";
import { searchProgress } from "./search-progress";

it.each([
  ["În ce proiect îl putem pune pe Alex Velea?", "projects"],
  ["Ce proiecte existente i se potrivesc INNEI?", "projects"],
  ["  UNDE  S-AR POTRIVI Antonia luna viitoare?", "projects"],
  ["Caut proiecte pentru INNA", "projects"],
  ["Propune-mi 3 proiecte pentru Antonia", "projects"],
  ["În ce emisiune se potrivește INNA?", "projects"],
  ["Proiecte pentru Antonia", "projects"],
  ["Suggest some open projects for INNA", "projects"],
  ["What projects could Alex Velea join?", "projects"],
  ["What video series could Antonia join next month?", "projects"],
  ["Where could Antonia fit?", "projects"],
  ["Cine ar merge în proiectul acesta?", "people"],
  ["Who should join this project?", "people"],
  ["Caut oameni pentru un proiect nou.", "people"],
  ["Cine a apărut în cel puțin 3 programe NIBIRU?", "facts"],
  ["Who appeared in 3+ NIBIRU programmes?", "facts"],
  ["Caut gazdă și comediant pentru un show live.", "groups"],
  ["Pair a host and a comedian for a live show.", "groups"],
  ["Ce proiect nou am putea face cu INNA?", "ideas"],
  ["Give me a new show idea for Micutzu.", "ideas"],
  ["În ce proiecte a apărut Antonia?", "search"],
  ["Which projects has INNA worked on?", "search"],
  ["NIBIRU", "search"],
])("provides a loading hint for %s", (text, expected) => {
  expect(searchProgress(text, null)).toBe(expected);
});

it("keeps the previous kind for a clear refinement only", () => {
  const current = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_inna", resultType: "projects" });
  expect(searchProgress("Doar emisiuni", current)).toBe("projects");
  expect(searchProgress("Only video series", current)).toBe("projects");
  expect(searchProgress("Who fits Antonia?", current)).toBe("people");
  expect(searchProgress("INNA?", current)).toBe("search");
  expect(searchProgress("Only in 2024", fillQueryDefaults({ intent: "facts" }))).toBe("facts");
});
