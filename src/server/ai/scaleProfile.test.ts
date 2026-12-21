import { expect, it } from "vitest";
import { identityProfile, sparseProfile } from "./scaleProfile";
import { profileTrios } from "./trioProfile";

it.each(["baseline", "marketing", "music", "entertainment"] as const)(
  "matches unrestricted exhaustive trios and all ten cards with %s weights", profile => {
    const report = profileTrios(48, profile);
    expect(report.triples).toBe(17296);
    expect(report.skipped).toBeGreaterThan(0);
    expect(report.atCut).toBeGreaterThan(1);
    expect(report.verifiedCards).toBe(10);
  });

it("keeps sparse profiles and measures name collisions without live model requests", async () => {
  expect(sparseProfile(100)).toMatchObject({ noHistory: 80, people: 10, pairs: 10 });
  const result = await identityProfile(125);
  expect(result.expandedBytes).toBeGreaterThan(result.originalBytes);
  expect(result).toMatchObject({ collisionPaused: true, recovered: true });
});

it.runIf(process.env.PROFILE_TRIOS === "1")("profiles 1,000 candidates against exhaustive search", async () => {
  const names = await identityProfile(1000);
  const sparse = sparseProfile(1000);
  const trios = profileTrios(1000);
  process.stdout.write(JSON.stringify({ names, sparse, trios, peakRssKiB: process.resourceUsage().maxRSS }) + "\n");
  expect(names).toMatchObject({ collisionPaused: true, recovered: true });
  expect(sparse.noHistory).toBe(800);
  expect(trios.triples).toBe(166167000);
}, 900000);
