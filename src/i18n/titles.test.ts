import { describe, expect, it } from "vitest";
import { loadDataset } from "@/server/db/seedFiles";
import { SHORT_TITLE_MAX, titleParts } from "./titles";

const data = loadDataset("data/seed");
const people = data.talents.map((t) => t.name.toLowerCase());

describe("titleParts", () => {
  it("gives every Project of the Dataset a short name without separators", () => {
    for (const { title, type } of data.projects) {
      const { short } = titleParts(title, type, people);
      expect(short.length, title).toBeGreaterThan(0);
      expect(short.length, title).toBeLessThanOrEqual(SHORT_TITLE_MAX);
      expect(short, title).not.toMatch(/ · | \| /);
    }
  });

  it.each([
    ["A fost o Glumă · Ep. 60 · Teoria Conspirației", "video_series", "A fost o Glumă, Ep. 60", "Teoria Conspirației"],
    ["NIBIRU · The Fool · George Tănase, Ioana State, Drăcea și Cîrje", "live_show", "NIBIRU, The Fool", "George Tănase, Ioana State, Drăcea și Cîrje"],
    ["SICKOTOY x INNA x ANTONIA feat. Eva Timush · Bad Girls", "music_video", "Bad Girls", "SICKOTOY x INNA x ANTONIA feat. Eva Timush"],
  ] as const)("keeps the name and puts the rest aside: %s", (title, type, short, rest) => {
    expect(titleParts(title, type, people)).toMatchObject({ short, rest });
  });
});
