import { describe, expect, it } from "vitest";
import { GET as brandPage } from "./brands/[id]/route";
import { routeId } from "./pageParts";
import { GET as projectPage } from "./projects/[id]/route";
import { GET as talentPage } from "./talents/[id]/route";

// The id of a page route is input like any other: it is checked with Zod
// before the Store is read (AGENTS.md, hard rule 10).

const request = new Request("http://localhost/api");
const withId = (id: string) => ({ params: Promise.resolve({ id }) });

describe("the id of a page route", () => {
  it("an id is passed on as it is", async () => {
    expect(await routeId(Promise.resolve({ id: "tal_selly" }))).toBe("tal_selly");
  });

  it("what is not an id is refused with invalid_request, by each of the three endpoints, without reading the Store", async () => {
    // No database is configured in the tests: an answer other than 400 would be `internal`.
    for (const GET of [talentPage, projectPage, brandPage]) {
      const response = await GET(request, withId(""));
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("invalid_request");
    }
  });
});
