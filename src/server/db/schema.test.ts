import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { restrictionSchema } from "../../shared/records";
import { restrictions } from "./schema";

describe("the order of the two Talents of a Restriction", () => {
  // A locale-sensitive database collation (en_US.utf8) puts `tal_alex_velea`
  // after `tal_alexandru_ion`; JavaScript, and so the Zod schema, puts it before.
  const pair = { talentAId: "tal_alex_velea", talentBId: "tal_alexandru_ion" };

  it("the Zod schema accepts the pair in the order JavaScript gives", () => {
    const record = { id: "res_1", ...pair, reason: "test", source: "test", updatedAt: "2026-12-01T00:00:00Z" };
    expect(restrictionSchema.safeParse(record).success).toBe(true);
  });

  it("the check of the table compares bytes too, whatever the collation of the database", () => {
    const [order] = getTableConfig(restrictions).checks;
    expect(order.name).toBe("restrictions_byte_order");
    expect(new PgDialect().sqlToQuery(order.value).sql).toBe(
      '"restrictions"."talent_a_id" < "restrictions"."talent_b_id" COLLATE "C"',
    );
  });
});
