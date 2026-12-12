import { createShell } from "./globe-surface";
import { highlights, rankMembers, type Hit } from "./globe-ranks";
import { connectionEdges } from "./globe-paths";

import type { Opportunity } from "@/shared/opportunity";
import { describe, expect, it } from "vitest";
import { initialCamera, projection, reachScale, seasonName, shell, talentPosition } from "./globe-map";

describe("Globe", () => {
  it("reduces only shell density for narrow screens or sustained slow frames", () => {
    const dots = createShell();
    const desktop = dots(1440, 0);
    const mobile = dots(375, 16.67);
    expect(mobile.length).toBeLessThan(desktop.length);
    expect(dots(1440, 500)).toBe(desktop);
    for (let i = 0; i < 7; i++) expect(dots(1440, 33)).toBe(desktop);
    expect(dots(1440, 33)).toBe(mobile);
    const view = projection(1440, 720, initialCamera(), true);
    const out = { x: 0, y: 0, z: 0 };
    for (const dot of mobile.slice(0, 500)) {
      const point = view.project(dot);
      const visible = view.projectInto(dot, out, true);
      expect(visible).toBe(point.z >= view.lens);
      if (visible) expect(out).toEqual(point);
    }
  });

  it("uses the same fixed Reach scale for every answer", () => {
    expect([null, 0, 10000, 10000000, 100000000].map(reachScale)).toEqual([0.8, 0.8, 0.8, 1.3, 1.3]);
  });

  it("keeps the shell spherical and reverses the visible side after half a turn", () => {
    const points = shell();
    expect(points.every(({ x, y, z }) => Math.abs(Math.hypot(x, y, z) - 1) < 1e-10)).toBe(true);
    const camera = initialCamera();
    const point = { x: 0, y: 0, z: 1 };
    const front = projection(1440, 720, camera, true);
    expect(front.project(point).z).toBeGreaterThan(0);
    camera.yaw += Math.PI;
    const back = projection(1440, 720, camera, true);
    expect(back.project(point).z).toBeCloseTo(-front.project(point).z);
  });

  it("uses the Project name from a next-season question in either language", () => {
    expect(seasonName("Cine ar fi potrivit pentru urmatorul sezon Buzz House?", "Buzz House: The Movie")).toBe("Buzz House");
    expect(seasonName("Cine e invitat în sezonul următor?", "Serialul")).toBe("Serialul");
    expect(seasonName("Who fits the next season of Example: Live?", "Example: Live")).toBe("Example: Live");
    expect(seasonName("Who fits this film?", "Buzz House: The Movie")).toBeNull();
  });
});

describe("Globe camera and ranked Opportunities", () => {
  it("fills the interior and both hemispheres at reproducible catalogue positions", () => {
    const view = projection(900, 600, initialCamera(), false);
    const points = Array.from({ length: 60 }, (_, i) => talentPosition(i % 20, 20, Math.floor(i / 20), 3));
    const radii = points.map(({ x, y, z }) => Math.hypot(x, y, z));
    expect(Math.max(...radii)).toBeLessThan(1);
    expect(radii.filter((r) => r < 0.6).length).toBeGreaterThan(8);
    expect(points.some((p) => view.project(p).z < -0.5)).toBe(true);
    expect(points.some((p) => view.project(p).z > 0.5)).toBe(true);
    expect(talentPosition(3, 20, 1, 3)).toEqual(points[23]);
  });

  it("zooms past the foreground into the centre and then the rear", () => {
    const view = (zoom: number) => projection(900, 600, { ...initialCamera(), zoom }, false);
    expect(view(1).clarity(0.6)).toBeGreaterThan(view(1).clarity(-0.5));
    expect(view(2).clarity(0)).toBeGreaterThan(view(2).clarity(0.6));
    expect(view(3).clarity(-0.5)).toBeGreaterThan(view(3).clarity(0));
    expect(view(3).perspective(0.5) / view(1).perspective(0.5))
      .toBeGreaterThan(view(3).perspective(-0.5) / view(1).perspective(-0.5));
  });

  const talent = { id: "a", name: "A", type: "", size: 7, color: "", kind: "talent" as const, x: 0, y: 0, z: 0.62 };

  it("reserves the ranked portrait position without enabling the skeleton as a target", () => {
    const view = projection(900, 600, initialCamera(), false);
    const members = rankMembers([{ id: "first", members: [{ id: talent.id }] } as Opportunity]);
    const hits: Hit[] = [];
    const points = new Map([[talent.id, view.project(talent)]]);
    const [skeleton] = highlights([talent], members, points, view, hits, false);
    expect(hits[0].inactive).toBe(true);
    const ready = { ...talent, portrait: {} as HTMLCanvasElement };
    const [portrait] = highlights([ready], members, points, view, [], false);
    expect(skeleton).toMatchObject({ x: portrait.x, y: portrait.y, r: portrait.r });
  });

  it("keeps the portrait and click target on the same point through a full turn, even at rear depth", () => {
    const marker = { ...talent, portrait: {} as HTMLCanvasElement };
    const members = rankMembers([{ id: "first", members: [{ id: marker.id }] } as Opportunity]);
    const depths = [];
    for (let i = 0; i <= 24; i++) {
      const view = projection(900, 600, { ...initialCamera(), yaw: i * Math.PI / 12 }, false);
      const point = view.project(marker);
      depths.push(point.z);
      const hits: Hit[] = [];
      const shown = highlights([marker], members, new Map([[marker.id, point]]), view, hits, false);
      expect(shown).toHaveLength(1);
      expect(shown[0]).toMatchObject(point);
      expect(hits[0].rank).toBe("first");
      expect(hits[0].x + hits[0].w / 2).toBeCloseTo(point.x);
      expect(hits[0].y + hits[0].h / 2).toBeCloseTo(point.y);
    }
    expect(Math.min(...depths)).toBeLessThan(-0.5);
    expect(Math.max(...depths)).toBeGreaterThan(0.5);
  });

  it("reserves the bottom of the canvas only for the detail rank selector", () => {
    const marker = { ...talent, portrait: {} as HTMLCanvasElement };
    const members = rankMembers([{ id: "first", members: [{ id: marker.id }] } as Opportunity]);
    const view = projection(900, 600, initialCamera(), false);
    const point = { x: 450, y: view.height - 36, z: 0 };
    const points = new Map([[marker.id, point]]);
    expect(highlights([marker], members, points, view, [], false)[0]).toMatchObject(point);
    const hits: Hit[] = [];
    highlights([marker], members, points, view, hits, true);
    expect(hits[0].y + hits[0].h).toBeLessThanOrEqual(view.height - 44);
  });

  it("traces both sides of a Connection Path through the shared Talent", () => {
    const edges = connectionEdges({ connectionPaths: [
      { fromId: "a", toId: "b", distance: 2, viaTalentId: "c", projectIds: ["p", "q"] },
      { fromId: "a", toId: "d", distance: null, viaTalentId: null, projectIds: [] },
    ] } as Opportunity);
    expect(edges).toEqual(new Map([["p", new Set(["a", "c"])], ["q", new Set(["c", "b"])]]));
  });

  it("shows a shared Talent once and prefers the active Opportunity over the best rank", () => {
    const first = { id: "first", members: [{ id: "a" }, { id: "b" }] } as Opportunity;
    const second = { id: "second", members: [{ id: "b" }, { id: "c" }] } as Opportunity;
    const list = [first, second];
    expect(rankMembers(list).get("b")?.rank).toBe(first.id);
    expect(rankMembers(list, second).size).toBe(3);
    expect(rankMembers(list, second).get("b")).toEqual({ rank: second.id, number: 2, on: true });
  });
});
