import connect, { sql } from "@databases/pg";

const db = connect();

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
    let stockPairStats = await tx.query(sql`
      SELECT covariance, correlation
      FROM StockPairStats
      WHERE 
        low_stock_symbol=${low_stock_symbol} AND 
        high_stock_symbol=${high_stock_symbol} AND 
        from_date=${from_date} AND 
        to_date=${to_date};
      `);

    if (stockStats.length === 0) {
      await createStockPairStats(low_stock_symbol, high_stock_symbol, from_date, to_date);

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

export async function createStockPairStats(stock_symbol_1, stock_symbol_2, from_date, to_date) {
  let low_stock_symbol;
  let high_stock_symbol;
  if (stock_symbol_1 > stock_symbol_2) {
    low_stock_symbol = stock_symbol_2;
    high_stock_symbol = stock_symbol_1;
  } else {
    low_stock_symbol = stock_symbol_1;
    high_stock_symbol = stock_symbol_2;
  }

  await db.tx(async (tx) => {
    const stockPairStats = await tx.query(sql`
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
        LowStockReturnData AS (
          SELECT at_date, percent_return
          FROM ReturnData
          WHERE 
            stock_symbol = ${low_stock_symbol} AND
            at_date >= ${from_date} AND
            at_date <= ${to_date}
        ),
        HighStockReturnData AS (
          SELECT at_date, percent_return
          FROM ReturnData
          WHERE 
            stock_symbol = ${high_stock_symbol} AND
            at_date >= ${from_date} AND
            at_date <= ${to_date}
        )
      SELECT
        CORR(LowStockReturnData.percent_return, HighStockReturnData.percent_return) AS correlation, 
        COVAR_SAMP(LowStockReturnData.percent_return, HighStockReturnData.percent_return) AS covariance
      FROM LowStockReturnData
      JOIN HighStockReturnData
      ON LowStockReturnData.at_date = HighStockReturnData.at_date;
      `);

    if (stockPairStats.length !== 1) {
      throw new Error("Couldn't calculate stock stats");
    }

    await tx.query(sql`
      INSERT INTO StockPairStats (low_stock_symbol, high_stock_symbol, from_date, to_date, correlation, covariance)
      VALUES (${low_stock_symbol}, ${high_stock_symbol}, ${from_date}, ${to_date}, ${stockPairStats[0].correlation}, ${stockPairStats[0].covariance})
      `);
  });
}
