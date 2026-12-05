import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error("Set TEST_DATABASE_URL to an explicitly disposable PostgreSQL database.");

test("course gaps: price variation, holding prediction and review deletion permissions", async () => {
  const database = "course_" + randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: base });
  const url = new URL(base);
  url.pathname = "/" + database;
  const setup = new pg.Client({ connectionString: url.href });
  let created = false;
  let db;
  const priorUrl = process.env.DATABASE_URL;
  try {
    await admin.connect();
    await admin.query("CREATE DATABASE " + database);
    created = true;
    await setup.connect();
    assert.equal((await setup.query("SELECT current_database() AS name")).rows[0].name, database);
    await setup.query(await readFile(new URL("../db/schema/schema.sql", import.meta.url), "utf8"));
    await setup.query(`
      INSERT INTO Users(id,display_name,email,password_hash) VALUES
        (1,'Alice','alice@example.test','fixture'),
        (2,'Bob','bob@example.test','fixture'),
        (3,'Carol','carol@example.test','fixture');
      INSERT INTO Stocks(symbol) VALUES ('DEMO_A'),('DEMO_B'),('DEMO_T');
      INSERT INTO Portfolios(id,user_id,label) VALUES (1,1,'Default');
      INSERT INTO PortfolioHoldings(portfolio_id,stock_symbol,num_shares) VALUES (1,'DEMO_T',2);
      INSERT INTO HistData(stock_symbol,at_date,close_price,trade_volume) VALUES
        ('DEMO_A','2020-01-01',10,100),('DEMO_A','2020-01-03',12,100),('DEMO_A','2020-01-05',11,100),
        ('DEMO_B','2020-01-01',20,100),('DEMO_B','2020-01-03',21,100),('DEMO_B','2020-01-05',22,100),
        ('DEMO_T','2020-01-01',10,100),('DEMO_T','2020-01-03',14,100),('DEMO_T','2020-01-05',18,100);
      INSERT INTO NewData(stock_symbol,at_date,close_price,trade_volume) VALUES
        ('DEMO_A','2020-01-07',14,100),('DEMO_B','2020-01-07',20,100),('DEMO_T','2020-01-07',22,100);
      INSERT INTO StockLists(id,user_id,label,is_public) VALUES (1,1,'Research',true);
      INSERT INTO StockListReviews(stock_list_id,reviewer_user_id,review_body) VALUES
        (1,2,'Bob review'),(1,3,'Carol review');
    `);
    process.env.DATABASE_URL = url.href;
    const client = await import("../db/client.js");
    db = client.db;
    const [context] = await db.query(client.sql`SELECT current_database() AS name`);
    assert.equal(context.name, database, "application connection must use the isolated database");
    const { getStockStat } = await import("../db/queries/stock_stats.js");
    const { getPortfolioPricePredictions } = await import("../db/queries/predictions.js");
    const { getPortfolioCloseHistory, addNewData } = await import("../db/queries/data.js");
    const { getStockListReviews, deleteStockListReview } = await import("../db/queries/stock_list_reviews.js");
    const mean = values => values.reduce((sum,n)=>sum+n,0)/values.length;
    const covariance = (a,b) => a.reduce((sum,n,i)=>sum+(n-mean(a))*(b[i]-mean(b)),0)/(a.length-1);
    const close = [12,11,14];
    const expectedCv = Math.sqrt(covariance(close,close))/mean(close);
    const stats = await getStockStat("DEMO_A","2020-01-03","2020-01-07");
    assert.ok(Math.abs(stats.coefficient_of_variance-expectedCv) < 1e-10);
    const series = [[10,12,11,14],[20,21,22,20],[10,14,18,22]];
    const returns = series.map(s => s.slice(1).map((n,i)=>(n-s[i])/s[i]));
    const market = returns[0].map((_,i)=>mean(returns.map(r=>r[i])));
    assert.ok(Math.abs(stats.beta-covariance(returns[0],market)/covariance(market,market)) < 1e-10);
    assert.deepEqual(await getStockStat("DEMO_A","2020-01-03","2020-01-07"),stats);
    const history = await getPortfolioCloseHistory(1,1,"DEMO_T","2020-01-01","2020-01-07");
    assert.deepEqual(history.map(row=>Number(row.close_price)), [10,14,18,22]);
    const predictions = await getPortfolioPricePredictions(1,1,"DEMO_T","2020-01-08","2020-01-09");
    assert.deepEqual(predictions.map(row=>row.at_date),["2020-01-08","2020-01-09"]);
    assert.ok(Math.abs(predictions[0].predicted_close-24)<1e-10);
    assert.ok(Math.abs(predictions[1].predicted_close-26)<1e-10);
    await assert.rejects(getPortfolioPricePredictions(2,1,"DEMO_T","2020-01-08","2020-01-09"),/Invalid portfolio/);
    await assert.rejects(getPortfolioPricePredictions(1,1,"DEMO_B","2020-01-08","2020-01-09"),/not held/);
    await assert.rejects(getPortfolioPricePredictions(1,1,"DEMO_T","2020-01-07","2020-01-09"),/after the latest/);
    await assert.rejects(deleteStockListReview(3,1,2),/No review to delete/);
    assert.equal((await getStockListReviews(3,1)).length,2);
    await setup.query("UPDATE StockLists SET is_public=false WHERE id=1");
    assert.equal((await getStockListReviews(1,1)).length,2);
    assert.equal((await getStockListReviews(2,1)).length,1);
    await assert.rejects(deleteStockListReview(3,1,2),/No review to delete/);
    await deleteStockListReview(1,1,2);
    assert.equal((await getStockListReviews(1,1)).length,1);
    await deleteStockListReview(3,1);
    assert.equal((await getStockListReviews(1,1)).length,0);
    await addNewData("DEMO_A","2020-01-04",null,13,null,null,100);
    const recalculated = await getStockStat("DEMO_A","2020-01-03","2020-01-07");
    const updated = [12,13,11,14];
    assert.ok(Math.abs(recalculated.coefficient_of_variance-Math.sqrt(covariance(updated,updated))/mean(updated))<1e-10);
    console.log("Verified close-level CV, return beta, cached/recomputed stats, holding history/predictions, owner/reviewer deletion.");
  } finally {
    if (db) await db.dispose();
    if (priorUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = priorUrl;
    await setup.end();
    try { if (created) await admin.query("DROP DATABASE " + database); }
    finally { await admin.end(); }
  }
});
