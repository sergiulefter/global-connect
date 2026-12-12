import { describe, expect, it } from "vitest";
import { MAX_POINTS } from "@/engine/values";
import { COMPONENTS, type Component, type Opportunity, type Reason, type ReasonOf } from "@/shared/opportunity";
import { differingFits, edgeOf, fitGroups, strongestReason, whyFirst } from "./compare";

const EMPTY_PARAMS: { [K in Component]: ReasonOf<K>["params"] } = {
  audience: { goal: "balanced", sharedCount: 0, totalCount: 0 },
  connection: { directPairs: 0, viaPairs: 0, unconnectedPairs: 0 },
  skills: { matchedSkillIds: [], missingSkillIds: [] },
  roles: { matchedRoles: [] },
  genre: { sharedCount: 0 },
  experience: { projectType: null, withExperience: 0, total: 1 },
  platform: { sharedPlatforms: [] },
  home: { internalCount: 0, total: 1 },
};

function opp(id: string, points: Partial<Record<Component, number>>, notApplicable: Component[] = []): Opportunity {
  const reasons = COMPONENTS.map(
    (c) =>
      ({
        component: c,
        points: points[c] ?? 0,
        maxPoints: MAX_POINTS[c],
        applicable: !notApplicable.includes(c),
        params: EMPTY_PARAMS[c],
      }) as Reason,
  );
  return {
    id,
    score: reasons.reduce((s, r) => s + r.points, 0),
    members: [],
    fitsRoles: [],
    reasons,
    connectionPaths: [],
    audienceExpansion: [],
    risks: [],
    unknowns: [],
  };
}

describe("strongestReason", () => {
  it("takes the most points, ties to the table order", () => {
    expect(strongestReason(opp("a", { audience: 10, connection: 12 }))?.component).toBe("connection");
    expect(strongestReason(opp("a", { audience: 12, connection: 12 }))?.component).toBe("audience");
  });
  it("skips Reasons that are not applicable", () => {
    expect(strongestReason(opp("a", { audience: 20, roles: 15 }, ["audience"]))?.component).toBe("roles");
  });
});

describe("edgeOf", () => {
  const list = [
    opp("a", { audience: 20, connection: 12, home: 5 }),
    opp("b", { audience: 20, connection: 4, home: 5 }),
    opp("c", { audience: 20, connection: 4, home: 0 }),
  ];
  it("names the Reason furthest above the median of the list", () => {
    expect(edgeOf(list[0], list)).toMatchObject({ kind: "edge", reason: { component: "connection" } });
  });
  it("falls back to Strength when nothing is above the median", () => {
    expect(edgeOf(list[2], list)).toMatchObject({ kind: "strength", reason: { component: "audience" } });
  });
  it("breaks equal leads by the larger share of maxPoints", () => {
    const l = [opp("x", { genre: 10, connection: 20 }), opp("y", { genre: 0, connection: 0 }), opp("z", {})];
    // both lead by 1.0 of their maxPoints and have full share: table order wins
    expect(edgeOf(l[0], l)?.reason.component).toBe("connection");
  });
  it("does not give every row the same sentence when the rows differ", () => {
    const l = [
      opp("1", { audience: 20, connection: 20, skills: 4 }),
      opp("2", { audience: 20, connection: 4, skills: 15 }),
      opp("3", { audience: 20, connection: 4, skills: 4, genre: 10 }),
      opp("4", { audience: 25, connection: 4, skills: 4 }),
    ];
    const edges = l.slice(1).map((o) => edgeOf(o, l)?.reason.component);
    expect(new Set(edges).size).toBe(3);
  });
});

describe("whyFirst", () => {
  it("gives at most two Reasons ahead and one behind, by difference share", () => {
    const first = opp("a", { audience: 10, connection: 20, skills: 15, roles: 15, home: 5 });
    const second = opp("b", { audience: 20, connection: 12, skills: 8, roles: 15, home: 0 });
    const w = whyFirst(first, second);
    expect(w.ahead.map((r) => r.component)).toEqual(["home", "skills"]);
    expect(w.behind?.component).toBe("audience");
    expect(w.equal).toBe(false);
  });
  it("says equal when every applicable Reason has the same points", () => {
    const w = whyFirst(opp("a", { audience: 10 }), opp("b", { audience: 10 }));
    expect(w).toEqual({ ahead: [], behind: null, equal: true });
  });
});

describe("Fits Roles of a group for a Project Anchor", () => {
  const withFits = (...roles: NonNullable<Opportunity["memberFitsRoles"]>[number]["roles"][]): Opportunity => ({
    ...opp("a+b+c", {}),
    memberFitsRoles: roles.map((list, i) => ({ talentId: `tal_${i}`, roles: list })),
  });

  it("one line serves the card when there is no list per member, or every member fits the same Roles", () => {
    expect(differingFits(opp("a", {}))).toBeNull();
    expect(differingFits(withFits(["guest"], ["guest"]))).toBeNull();
    expect(differingFits(withFits([], []))).toBeNull();
  });

  it("gives the list per member when one member fits and another does not", () => {
    const o = withFits(["guest"], []);
    expect(differingFits(o)).toEqual(o.memberFitsRoles);
  });

  it("groups the members who fit by their Roles, in member order, and leaves out who fits none", () => {
    const o = withFits(["guest"], [], ["guest"], ["guest", "host"]);
    expect(fitGroups(o.memberFitsRoles ?? [])).toEqual([
      { roles: ["guest"], talentIds: ["tal_0", "tal_2"] },
      { roles: ["guest", "host"], talentIds: ["tal_3"] },
    ]);
  });
});
