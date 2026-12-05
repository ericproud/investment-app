import "dotenv/config";
import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const migration = await readFile(new URL("../db/schema/migrate-integrity.sql", import.meta.url), "utf8");

await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SET LOCAL lock_timeout = '10s'");
  await client.query(migration);
  await client.query("COMMIT");
  console.log("Database integrity migration complete. User data preserved; statistics will be recalculated.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
