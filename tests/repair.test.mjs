import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import pg from "pg";

const root = fileURLToPath(new URL("../", import.meta.url));
const baseUrl = process.env.TEST_DATABASE_URL;
if (!baseUrl) throw new Error("Set TEST_DATABASE_URL to an explicitly disposable PostgreSQL database.");
const schemaSql = await readFile(new URL("../db/schema/schema.sql", import.meta.url), "utf8");

async function isolated(run) {
  const schema = "repair_" + randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: baseUrl });
  const url = new URL(baseUrl);
  url.searchParams.set("options", "-c search_path=" + schema);
  const client = new pg.Client({ connectionString: url.href });
  let created = false;
  try {
    await admin.connect();
    await admin.query("CREATE SCHEMA " + schema);
    created = true;
    await client.connect();
    const active = await client.query("SELECT current_schema() AS name");
    assert.equal(active.rows[0].name, schema);
    await client.query(schemaSql);
    const script = (name, args = [], expected = null) => {
      const result = spawnSync(process.execPath, ["scripts/" + name, ...args], {
        cwd: root, env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8",
        timeout: 120000, maxBuffer: 2 * 1024 * 1024,
      });
      const output = result.stdout + result.stderr;
      assert.ifError(result.error);
      if (expected) {
        assert.notEqual(result.status, 0, output);
        assert.match(output, expected);
      } else assert.equal(result.status, 0, output);
      return output;
    };
    await run(client, script);
  } finally {
    await client.end();
    try { if (created) await admin.query("DROP SCHEMA " + schema + " CASCADE"); }
    finally { await admin.end(); }
  }
}

const header = "Timestamp,Open,High,Low,Close,Volume,Code\n";
const count = async (client, table) => Number((await client.query("SELECT count(*) AS n FROM " + table)).rows[0].n);

test("population is atomic, repeatable, validates prices and invalidates caches", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cscc43-repair-"));
  try {
    const csv = async (name, rows) => {
      const path = join(dir, name + ".csv");
      await writeFile(path, header + rows.join("\n") + "\n");
      return path;
    };
    const first = "2013-02-08,15.07,15.12,14.63,14.75,8407500,AAL";
    const small = await csv("partial", [first]);
    const conflict = await csv("conflict", [first.replace("14.75", "14.76")]);
    const overlap = await csv("overlap", [first]);
    const duplicates = await csv("duplicate", [first, first]);
    const recent = await csv("recent", ["2018-02-08,,55,45,50,100,AAL"]);
    const invalid = await csv("invalid", ["2018-02-09,,,,-1,100,AAL"]);
    await isolated(async (db, run) => {
      run("db-populate.js", ["--history", small], /Historical data verification failed/);
      assert.equal(await count(db, "HistData"), 0);
      assert.equal(await count(db, "Stocks"), 0);
      assert.match(run("db-populate.js"), /HistData: inserted 619040 rows/);
      run("db-verify-history.js");
      assert.match(run("db-populate.js"), /HistData: inserted 0 rows/);
      assert.equal(await count(db, "HistData"), 619040);
      assert.equal(await count(db, "Stocks"), 505);
      await db.query("INSERT INTO StockStats(stock_symbol,from_date,to_date,coefficient_of_variance,beta) VALUES ('AAL','2017-01-01','2018-02-07',1,1)");
      await db.query("INSERT INTO StockPairStats(low_stock_symbol,high_stock_symbol,from_date,to_date,covariance,correlation) VALUES ('AAL','AAL','2017-01-01','2018-02-07',1,1)");
      run("db-populate.js", ["--history", conflict], /Conflicting existing observation/);
      run("db-populate.js", ["--history", small, "--recent", overlap], /overlaps between/);
      run("db-populate.js", ["--history", duplicates], /duplicate key/);
      run("db-populate.js", ["--history", small, "--recent", invalid], /check constraint/);
      assert.equal(await count(db, "NewData"), 0);
      assert.equal(await count(db, "StockStats"), 1);
      assert.equal(await count(db, "StockPairStats"), 1);
      assert.match(run("db-populate.js", ["--history", small, "--recent", recent]), /NewData: inserted 1 rows/);
      assert.equal(await count(db, "NewData"), 1);
      assert.equal(await count(db, "StockStats"), 0);
      assert.equal(await count(db, "StockPairStats"), 0);
      assert.match(run("db-populate.js", ["--history", small, "--recent", recent]), /NewData: inserted 0 rows/);
      run("db-verify-history.js");
    });
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("migration preserves data, rejects duplicate display names, restores restrictive foreign keys", async () => {
  await isolated(async (db, run) => {
    await db.query(`
      ALTER TABLE Users DROP CONSTRAINT users_display_name_key;
      INSERT INTO Users(id,display_name,email,password_hash) VALUES (1,'Alice','a@example.test','test'), (2,'Alice','b@example.test','test');
      INSERT INTO Stocks(symbol) VALUES ('DEMO');
      INSERT INTO Portfolios(id,user_id,label,cash_balance) VALUES (1,1,'Default',646);
      INSERT INTO PortfolioHoldings(portfolio_id,stock_symbol,num_shares) VALUES (1,'DEMO',7);
      INSERT INTO StockTransactions(portfolio_id,stock_symbol,stock_transaction_type,num_shares,share_price) VALUES (1,'DEMO','buy',7,10);
      ALTER TABLE PortfolioHoldings DROP CONSTRAINT portfolioholdings_stock_symbol_fkey;
      ALTER TABLE PortfolioHoldings ADD CONSTRAINT portfolioholdings_stock_symbol_fkey FOREIGN KEY(stock_symbol) REFERENCES Stocks(symbol) ON DELETE CASCADE;
      ALTER TABLE StockTransactions DROP CONSTRAINT stocktransactions_stock_symbol_fkey;
      ALTER TABLE StockTransactions ADD CONSTRAINT stocktransactions_stock_symbol_fkey FOREIGN KEY(stock_symbol) REFERENCES Stocks(symbol) ON DELETE CASCADE;
      ALTER TABLE StockTransactions DROP CONSTRAINT stocktransactions_share_price_check;
      ALTER TABLE StockTransactions ADD CONSTRAINT stocktransactions_share_price_check CHECK(share_price > 0);
    `);
    run("db-migrate.js", [], /Duplicate display names/);
    assert.equal(await count(db, "Users"), 2);
    assert.equal(await count(db, "StockTransactions"), 1);
    await db.query("UPDATE Users SET display_name='Bob' WHERE id=2");
    run("db-migrate.js");
    run("db-migrate.js");
    await assert.rejects(db.query("DELETE FROM Stocks WHERE symbol='DEMO'"), /foreign key constraint/);
    await assert.rejects(db.query("UPDATE Users SET display_name='Alice' WHERE id=2"), /unique constraint/);
    await db.query("INSERT INTO StockTransactions(portfolio_id,stock_symbol,stock_transaction_type,num_shares,share_price) VALUES (1,'DEMO','buy',1,0)");
    assert.equal(await count(db, "PortfolioHoldings"), 1);
    assert.equal(await count(db, "StockTransactions"), 2);
    assert.equal(Number((await db.query("SELECT cash_balance FROM Portfolios WHERE id=1")).rows[0].cash_balance), 646);
  });
});
