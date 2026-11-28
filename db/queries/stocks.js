import connect, { sql } from "@databases/pg";

const db = connect();

/*
CREATE TABLE IF NOT EXISTS Stocks (
  symbol VARCHAR(16) PRIMARY KEY
);
*/

export async function getStocks() {
  return await db.query(sql`
    SELECT *
    FROM Stocks
    ;`);
}

export async function createStock(stock_symbol) {
  return await db.query(sql`
    INSERT INTO Stocks (symbol)
    VALUES (${stock_symbol});
    ;`);
}

export async function deleteStock(stock_symbol) {
  return await db.query(sql`
    DELETE FROM Stocks
    WHERE symbol = ${stock_symbol};
    ;`);
}
