import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { readSeedFiles } from "@/server/db/seedFiles";
import sources from "../../public/assets/talents/sources.json";

it("provides a valid sourced local WebP and crop for every configured portrait", () => {
  const { talents } = readSeedFiles(join(process.cwd(), "data", "seed"));
  const talentIds = new Set(talents.map((t) => t.id));
  expect(Object.keys(sources).length).toBeGreaterThan(0);
  for (const [id, { page, image, focus }] of Object.entries(sources)) {
    expect(talentIds.has(id)).toBe(true);
    expect(new URL(page).protocol).toBe("https:");
    expect(new URL(image).protocol).toBe("https:");
    expect(focus).toHaveLength(3);
    expect(focus.every((value) => value > 0 && value <= 1)).toBe(true);
    const bytes = readFileSync(join(process.cwd(), "public", "assets", "talents", id + ".webp"));
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  }
});
