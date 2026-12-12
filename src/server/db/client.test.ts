import { afterEach, describe, expect, it, vi } from "vitest";
import { openDb } from "./client";

// No connection is opened here: a pool connects only when it is first used.

describe("the connection pool", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("an idle connection the database closed is logged, not thrown, and the log has no password", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://someone:secret-password@localhost:5432/nowhere");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { db, close } = openDb();
    const pool = db.$client;

    expect(pool.listenerCount("error")).toBe(1);
    const lost = Object.assign(new Error("terminating connection due to administrator command"), { code: "57P01" });
    // With no listener, `emit("error")` throws: this line is the uncaught exception of a running app.
    expect(() => pool.emit("error", lost)).not.toThrow();

    expect(logged.mock.calls).toEqual([
      ["[db] idle connection lost: 57P01 terminating connection due to administrator command"],
    ]);
    expect(JSON.stringify(logged.mock.calls)).not.toContain("secret-password");
    logged.mockRestore();
    await close();
  });
});
