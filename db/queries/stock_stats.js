import { db, sql } from '../client.js';
import { validateDateRange } from './date_validation.js';


/*
  CREATE TABLE IF NOT EXISTS HistData (
    stock_symbol VARCHAR(16) NOT NULL REFERENCES Stocks(symbol),
    at_date DATE NOT NULL,
    open_price DOUBLE PRECISION,
    close_price DOUBLE PRECISION NOT NULL,
    high_price DOUBLE PRECISION,
    low_price DOUBLE PRECISION,
    trade_volume BIGINT NOT NULL,
    PRIMARY KEY (stock_symbol, at_date),
    CHECK (open_price >= 0),
    CHECK (close_price >= 0),
    CHECK (high_price >= 0),
    CHECK (low_price >= 0),
    CHECK (trade_volume >= 0)
  );

  CREATE TABLE IF NOT EXISTS NewData (
    stock_symbol VARCHAR(16) NOT NULL REFERENCES Stocks(symbol),
    at_date DATE NOT NULL,
    open_price DOUBLE PRECISION,
    close_price DOUBLE PRECISION NOT NULL,
    high_price DOUBLE PRECISION,
    low_price DOUBLE PRECISION,
    trade_volume BIGINT NOT NULL,
    PRIMARY KEY (stock_symbol, at_date),
    CHECK (open_price >= 0),
    CHECK (close_price >= 0),
    CHECK (high_price >= 0),
    CHECK (low_price >= 0),
    CHECK (trade_volume >= 0)
  );

  CREATE TABLE IF NOT EXISTS StockStats (
    stock_symbol VARCHAR(16) NOT NULL REFERENCES Stocks(symbol),
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    coefficient_of_variance DOUBLE PRECISION NOT NULL,
    beta DOUBLE PRECISION NOT NULL,
    computed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (stock_symbol, from_date, to_date),
    CHECK (from_date <= to_date)
  );
  */

export async function getStockStat(stock_symbol, from_date, to_date) {
  validateDateRange(from_date, to_date);
  return await db.tx(async (tx) => {
    await tx.query(sql`LOCK TABLE HistData, NewData IN SHARE MODE;`);
    let stockStats = await tx.query(sql`
      SELECT coefficient_of_variance, beta
      FROM StockStats
      WHERE stock_symbol=${stock_symbol} AND from_date=${from_date} AND to_date=${to_date};
      `);

    if (stockStats.length === 0) {
      await createStockStat(stock_symbol, from_date, to_date, tx);

      stockStats = await tx.query(sql`
        SELECT coefficient_of_variance, beta
        FROM StockStats
        WHERE stock_symbol=${stock_symbol} AND from_date=${from_date} AND to_date=${to_date};
        `);
    }

    if (stockStats.length === 0) {
      throw new Error("Couldn't get stock stats");
    }

    return stockStats[0];
  });
}

export async function createStockStat(stock_symbol, from_date, to_date, transaction = null) {
  validateDateRange(from_date, to_date);
  const calculate = async (tx) => {
    await tx.query(sql`LOCK TABLE HistData, NewData IN SHARE MODE;`);
    const stockStats = await tx.query(sql`
      WITH 
        PreviousClose AS (
          SELECT stock_symbol, at_date, close_price,
            LAG(close_price) OVER (PARTITION BY stock_symbol ORDER BY at_date) AS previous_close
          FROM Data
          WHERE at_date <= ${to_date}
        ),
        ReturnData AS (
          SELECT stock_symbol, at_date,
            (close_price - previous_close) / NULLIF(previous_close, 0) AS percent_return
          FROM PreviousClose
          WHERE at_date >= ${from_date}
        ),
        AlignedReturns AS (
          SELECT at_date,
            AVG(percent_return) AS market_return,
            MAX(percent_return) FILTER (WHERE stock_symbol = ${stock_symbol}) AS stock_return
          FROM ReturnData
          GROUP BY at_date
        ), PriceVariation AS (
          SELECT STDDEV_SAMP(close_price) / NULLIF(AVG(close_price), 0)
            AS coefficient_of_variance
          FROM Data
          WHERE stock_symbol = ${stock_symbol}
            AND at_date BETWEEN ${from_date} AND ${to_date}
        ), MarketBeta AS (
          SELECT COVAR_SAMP(market_return, stock_return)
            / NULLIF(VAR_SAMP(market_return), 0) AS beta
          FROM AlignedReturns
          WHERE stock_return IS NOT NULL AND market_return IS NOT NULL
        )
      SELECT PriceVariation.coefficient_of_variance, MarketBeta.beta
      FROM PriceVariation CROSS JOIN MarketBeta;
      `);

    if (stockStats.length !== 1 ||
        [stockStats[0].coefficient_of_variance, stockStats[0].beta].some(
          value => value === null || !Number.isFinite(Number(value)))) {
      throw new Error("Insufficient price history or undefined stock statistics");
    }

    await tx.query(sql`
      INSERT INTO StockStats (stock_symbol, from_date, to_date, coefficient_of_variance, beta)
      VALUES (${stock_symbol}, ${from_date}, ${to_date}, ${stockStats[0].coefficient_of_variance}, ${stockStats[0].beta})
      ON CONFLICT (stock_symbol, from_date, to_date) DO NOTHING;
      `);
  };
  return transaction ? await calculate(transaction) : await db.tx(calculate);
}
