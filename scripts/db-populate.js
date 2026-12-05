import "dotenv/config";
import { access, open } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { pipeline } from "node:stream/promises";
import pg from "pg";
import { from as copyFrom } from "pg-copy-streams";
import { assertHistorySummary, getHistorySummary, printHistorySummary } from "./history-verification.js";

const { values } = parseArgs({
  options: { history: { type: "string" }, recent: { type: "string" } },
});
const history = values.history ?? fileURLToPath(new URL("../db/static_data/SP500History.csv", import.meta.url));
const inputs = [["history_stage", "HistData", history]];
if (values.recent) inputs.push(["recent_stage", "NewData", values.recent]);
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
for (const [, , path] of inputs) await access(path);

const columns = "at_date, open_price, high_price, low_price, close_price, trade_volume, stock_symbol";
const prices = ["open_price", "high_price", "low_price", "close_price"];
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

async function stage(name, path) {
  const file = await open(path, "r");
  try {
    const buffer = Buffer.alloc(256);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    const header = buffer.subarray(0, bytesRead).toString("utf8").split(/\r?\n/, 1)[0];
    if (header !== "Timestamp,Open,High,Low,Close,Volume,Code") {
      throw new Error(`Invalid CSV header: ${path}`);
    }
  } finally {
    await file.close();
  }
  await client.query(`
    CREATE TEMP TABLE ${name} (
      at_date DATE NOT NULL CHECK (isfinite(at_date)),
      open_price DOUBLE PRECISION,
      high_price DOUBLE PRECISION,
      low_price DOUBLE PRECISION,
      close_price DOUBLE PRECISION NOT NULL,
      trade_volume BIGINT NOT NULL CHECK (trade_volume >= 0),
      stock_symbol VARCHAR(16) NOT NULL CHECK (length(trim(stock_symbol)) > 0 AND stock_symbol = trim(stock_symbol)),
      PRIMARY KEY (stock_symbol, at_date),
      ${prices.map(p => `CHECK (${p} >= 0 AND ${p} < 'Infinity'::float8)`).join(",\n")}
    ) ON COMMIT DROP
  `);
  const stream = client.query(copyFrom(`COPY ${name} (${columns}) FROM STDIN WITH (FORMAT csv, HEADER)`));
  await pipeline(createReadStream(path), stream);
}

async function importStage(name, target) {
  const other = target === "HistData" ? "NewData" : "HistData";
  const overlap = await client.query(`
    SELECT s.stock_symbol, s.at_date FROM ${name} s
    JOIN ${other} d USING (stock_symbol, at_date) LIMIT 1
  `);
  if (overlap.rowCount) throw new Error(`Price data overlaps between HistData and NewData: ${overlap.rows[0].stock_symbol}`);
  const fields = [...prices, "trade_volume"];
  const conflict = await client.query(`
    SELECT s.stock_symbol, s.at_date FROM ${name} s
    JOIN ${target} d USING (stock_symbol, at_date)
    WHERE ROW(${fields.map(f => "s." + f).join(",")})
      IS DISTINCT FROM ROW(${fields.map(f => "d." + f).join(",")}) LIMIT 1
  `);
  if (conflict.rowCount) throw new Error(`Conflicting existing observation in ${target}: ${conflict.rows[0].stock_symbol}`);
  await client.query(`
    INSERT INTO Stocks(symbol) SELECT DISTINCT stock_symbol FROM ${name}
    ON CONFLICT (symbol) DO NOTHING
  `);
  const result = await client.query(`
    INSERT INTO ${target} (${columns}) SELECT ${columns} FROM ${name}
    ON CONFLICT (stock_symbol, at_date) DO NOTHING
  `);
  return result.rowCount;
}

await client.connect();
try {
  await client.query("BEGIN");
  for (const [name, , path] of inputs) await stage(name, path);
  // Same lock order as manual price insertion and analytics readers.
  await client.query("LOCK TABLE HistData, NewData IN SHARE ROW EXCLUSIVE MODE");
  const inserted = [];
  for (const [name, target] of inputs) inserted.push([target, await importStage(name, target)]);
  const existingOverlap = await client.query(`
    SELECT 1 FROM HistData JOIN NewData USING (stock_symbol, at_date) LIMIT 1
  `);
  if (existingOverlap.rowCount) throw new Error("Existing historical/new data overlap; resolve conflicting observations before population.");
  const summary = await getHistorySummary(client);
  assertHistorySummary(summary);
  if (inserted.some(([, count]) => count > 0)) {
    // Every beta depends on market-wide prices.
    await client.query("DELETE FROM StockStats; DELETE FROM StockPairStats;");
  }
  await client.query("COMMIT");
  for (const [target, count] of inserted) console.log(`${target}: inserted ${count} rows.`);
  printHistorySummary(summary);
  console.log("Database populated.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
