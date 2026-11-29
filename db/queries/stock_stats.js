import connect, { sql } from "@databases/pg";

const db = connect();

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
  return await db.tx(async (tx) => {
    let stockStats = await tx.query(sql`
      SELECT coefficient_of_variance, beta
      FROM StockStats
      WHERE stock_symbol=${stock_symbol} AND from_date=${from_date} AND to_date=${to_date};
      `);

    if (stockStats.length === 0) {
      await createStockStat(stock_symbol, from_date, to_date);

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

export async function createStockStat(stock_symbol, from_date, to_date) {
  await db.tx(async (tx) => {
    const stockStats = await tx.query(sql`
      WITH 
        ReturnData AS (
          SELECT curr.stock_symbol, curr.at_date, (curr.close_price - prev.close_price) / prev.close_price AS percent_return
          FROM Data curr
          LEFT JOIN Data prev
            ON curr.stock_symbol = prev.stock_symbol
            AND prev.at_date = (
              SELECT MAX(d.at_date)
              FROM Data d
              WHERE d.stock_symbol = curr.stock_symbol
                AND d.at_date < curr.at_date
            )
        ),
        MarketReturnData AS (
          SELECT at_date, AVG(percent_return) as percent_return
          FROM ReturnData
          WHERE
            at_date >= ${from_date} AND
            at_date <= ${to_date}
          GROUP BY at_date

        ),
        StockReturnData AS (
          SELECT at_date, percent_return
          FROM ReturnData
          WHERE 
            stock_symbol = ${stock_symbol} AND
            at_date >= ${from_date} AND
            at_date <= ${to_date}
        )
      SELECT
        STDDEV(StockReturnData.percent_return) / AVG(StockReturnData.percent_return) AS coefficient_of_variance, 
        COVAR_SAMP(MarketReturnData.percent_return, StockReturnData.percent_return) / VARIANCE(MarketReturnData.percent_return) AS beta
      FROM MarketReturnData
      JOIN StockReturnData
      ON MarketReturnData.at_date = StockReturnData.at_date;
      `);

    if (stockStats.length !== 1) {
      throw new Error("Couldn't calculate stock stats");
    }

    await tx.query(sql`
      INSERT INTO StockStats (stock_symbol, from_date, to_date, coefficient_of_variance, beta)
      VALUES (${stock_symbol}, ${from_date}, ${to_date}, ${stockStats[0].coefficient_of_variance}, ${stockStats[0].beta})
      `);
  });
}
