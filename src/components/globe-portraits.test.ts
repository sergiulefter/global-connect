import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { readSeedFiles } from "@/server/db/seedFiles";
import sources from "../../public/assets/talents/sources.json";

it("provides a sourced local WebP and a crop for every Talent in the Dataset", () => {
  const { talents } = readSeedFiles(join(process.cwd(), "data", "seed"));
  expect(Object.keys(sources).sort()).toEqual(talents.map((t) => t.id).sort());
  for (const [id, { page, image, focus }] of Object.entries(sources)) {
    expect(new URL(page).protocol).toBe("https:");
    expect(new URL(image).protocol).toBe("https:");
    expect(focus).toHaveLength(3);
    expect(focus.every((value) => value > 0 && value <= 1)).toBe(true);
    const bytes = readFileSync(join(process.cwd(), "public", "assets", "talents", id + ".webp"));
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  }
});
