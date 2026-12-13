import { expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { peopleView } from "./people-view";

const view = (input: QueryInput) => peopleView(fillQueryDefaults({ resultType: "people", ...input }));

it("keeps the Globe free of rankings until there are search criteria", () => {
  expect(view({})).toBe("browse");
  expect(view({ goal: "new_audience", profile: "music" })).toBe("browse");
});

it("shows filtered Talents without a score when there is no comparison", () => {
  expect(view({ talentTypes: ["singer"] })).toBe("filtered");
  expect(view({ includeExternal: false })).toBe("filtered");
  expect(view({ periodStart: "2026-12-01", periodEnd: "2026-12-15" })).toBe("filtered");
  expect(view({ budget: 0 })).toBe("filtered");
  expect(view({ limit: 3 })).toBe("filtered");
});

it("keeps the usual results for an Anchor, Project type or group", () => {
  expect(view({ anchorType: "talent", anchorId: "tal_inna" })).toBe("results");
  expect(view({ projectType: "film", roles: ["guest"] })).toBe("results");
  expect(view({ resultType: "groups" })).toBe("results");
});

it("never hides factual answers or paused searches", () => {
  expect(view({ intent: "facts" })).toBe("results");
  expect(view({ unverified: ["campaign history"] })).toBe("results");
});
