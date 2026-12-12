import { openDb } from "./client";

const { db, close } = openDb();
db.$client.query("select 1").then(() => console.log("Store reachable.")).catch(() => {
  console.error("Store unreachable. Check the Neon runtime DATABASE_URL.");
  process.exitCode = 1;
}).finally(close);
