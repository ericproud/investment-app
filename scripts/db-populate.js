import "dotenv/config";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import pg from "pg";
import { from as copyFrom } from "pg-copy-streams";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  const files = [
    ["Stocks(symbol)", "StockSymbols.csv"],
    ["HistData(at_date, open_price, high_price, low_price, close_price, trade_volume, stock_symbol)", "SP500History.csv"],
    ["NewData(at_date, open_price, high_price, low_price, close_price, trade_volume, stock_symbol)", "SP500New.csv"],
  ];

  await client.query("BEGIN");

  for (const [table, file] of files) {
    const stream = client.query(copyFrom(`COPY ${table} FROM STDIN WITH (FORMAT csv, HEADER)`));
    await pipeline(createReadStream(new URL("../db/static_data/" + file, import.meta.url)), stream);
  }

  await client.query("COMMIT");
  console.log("Database populated.");
} finally {
  await client.end();
}
