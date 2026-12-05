import { db, sql } from '../client.js';
import { validateDateRange } from './date_validation.js';


/*
CREATE TABLE IF NOT EXISTS StockPairStats (
  low_stock_symbol VARCHAR(16) NOT NULL REFERENCES Stocks(symbol),
  high_stock_symbol VARCHAR(16) NOT NULL REFERENCES Stocks(symbol),
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  covariance DOUBLE PRECISION NOT NULL,
  correlation DOUBLE PRECISION NOT NULL,
  computed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (low_stock_symbol, high_stock_symbol, from_date, to_date),
  CHECK (low_stock_symbol <= high_stock_symbol),
  CHECK (from_date <= to_date)
);
*/

export async function getStockPairStats(stock_symbol_1, stock_symbol_2, from_date, to_date) {
  validateDateRange(from_date, to_date);
  let low_stock_symbol;
  let high_stock_symbol;
  if (stock_symbol_1 > stock_symbol_2) {
    low_stock_symbol = stock_symbol_2;
    high_stock_symbol = stock_symbol_1;
  } else {
    low_stock_symbol = stock_symbol_1;
    high_stock_symbol = stock_symbol_2;
  }

  return await db.tx(async (tx) => {
    await tx.query(sql`LOCK TABLE HistData, NewData IN SHARE MODE;`);
    let stockPairStats = await tx.query(sql`
      SELECT covariance, correlation
      FROM StockPairStats
      WHERE 
        low_stock_symbol=${low_stock_symbol} AND 
        high_stock_symbol=${high_stock_symbol} AND 
        from_date=${from_date} AND 
        to_date=${to_date};
      `);

    if (stockPairStats.length === 0) {
      await createStockPairStats(low_stock_symbol, high_stock_symbol, from_date, to_date, tx);

      stockPairStats = await tx.query(sql`
        SELECT covariance, correlation
        FROM StockPairStats
        WHERE 
          low_stock_symbol=${low_stock_symbol} AND 
          high_stock_symbol=${high_stock_symbol} AND 
          from_date=${from_date} AND 
          to_date=${to_date};
        `);
    }
    if (stockPairStats.length === 0) {
      throw new Error("Couldn't get stock stats");
    }

    return stockPairStats[0];
  });
}

export async function createStockPairStats(stock_symbol_1, stock_symbol_2, from_date, to_date, transaction = null) {
  validateDateRange(from_date, to_date);
  let low_stock_symbol;
  let high_stock_symbol;
  if (stock_symbol_1 > stock_symbol_2) {
    low_stock_symbol = stock_symbol_2;
    high_stock_symbol = stock_symbol_1;
  } else {
    low_stock_symbol = stock_symbol_1;
    high_stock_symbol = stock_symbol_2;
  }

  const calculate = async (tx) => {
    await tx.query(sql`LOCK TABLE HistData, NewData IN SHARE MODE;`);
    const stockPairStats = await tx.query(sql`
      WITH 
        PreviousClose AS (
          SELECT stock_symbol, at_date, close_price,
            LAG(close_price) OVER (PARTITION BY stock_symbol ORDER BY at_date) AS previous_close
          FROM Data
          WHERE at_date <= ${to_date}
            AND stock_symbol IN (${low_stock_symbol}, ${high_stock_symbol})
        ),
        ReturnData AS (
          SELECT stock_symbol, at_date,
            (close_price - previous_close) / NULLIF(previous_close, 0) AS percent_return
          FROM PreviousClose
          WHERE at_date >= ${from_date}
        ),
        AlignedReturns AS (
          SELECT at_date,
            MAX(percent_return) FILTER (WHERE stock_symbol = ${low_stock_symbol}) AS low_return,
            MAX(percent_return) FILTER (WHERE stock_symbol = ${high_stock_symbol}) AS high_return
          FROM ReturnData
          GROUP BY at_date
        )
      SELECT
        CORR(low_return, high_return) AS correlation,
        COVAR_SAMP(low_return, high_return) AS covariance
      FROM AlignedReturns
      WHERE low_return IS NOT NULL AND high_return IS NOT NULL;
      `);

    if (stockPairStats.length !== 1 ||
        [stockPairStats[0].correlation, stockPairStats[0].covariance].some(
          value => value === null || !Number.isFinite(Number(value)))) {
      throw new Error("Insufficient price history or undefined pair statistics");
    }

    await tx.query(sql`
      INSERT INTO StockPairStats (low_stock_symbol, high_stock_symbol, from_date, to_date, correlation, covariance)
      VALUES (${low_stock_symbol}, ${high_stock_symbol}, ${from_date}, ${to_date}, ${stockPairStats[0].correlation}, ${stockPairStats[0].covariance})
      ON CONFLICT (low_stock_symbol, high_stock_symbol, from_date, to_date) DO NOTHING;
      `);
  };
  return transaction ? await calculate(transaction) : await db.tx(calculate);
}
