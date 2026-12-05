import { db, sql } from '../client.js';
import { dateNumber, validateDateRange } from './date_validation.js';
import { invalidatePriceStats } from './stats_cache.js';


export async function getData(stock_symbol, from_date, to_date) {
  validateDateRange(from_date, to_date);
  return await db.query(sql`
    SELECT at_date, open_price, close_price, high_price, low_price, trade_volume
    FROM Data
    WHERE stock_symbol=${stock_symbol} AND at_date>=${from_date} AND at_date <=${to_date}
    ;`);
}

export async function addNewData(
  stock_symbol,
  at_date,
  open_price,
  close_price,
  high_price,
  low_price,
  trade_volume,
) {
  if (typeof stock_symbol !== 'string' || !stock_symbol.trim() || stock_symbol.length > 16) {
    throw new Error("Invalid stock symbol");
  }
  dateNumber(at_date);

  for (const price of [open_price, high_price, low_price]) {
    if (price != null && (!Number.isFinite(price) || price < 0)) {
      throw new Error("Invalid price");
    }
  }

  if (!Number.isFinite(close_price) || close_price < 0) {
    throw new Error("Invalid close price");
  }

  if (!Number.isSafeInteger(trade_volume) || trade_volume < 0) {
    throw new Error("Invalid trade volume");
  }

  return await db.tx(async (tx) => {
    await tx.query(sql`LOCK TABLE HistData, NewData IN SHARE ROW EXCLUSIVE MODE;`);
    const existing = await tx.query(sql`
      SELECT stock_symbol
      FROM HistData
      WHERE stock_symbol = ${stock_symbol} AND at_date = ${at_date}

      UNION ALL

      SELECT stock_symbol
      FROM NewData
      WHERE stock_symbol = ${stock_symbol} AND at_date = ${at_date}

      LIMIT 1;
    `);

    if (existing.length !== 0) {
      throw new Error("Price data already exists for this date");
    }

    const inserted = await tx.query(sql`
      INSERT INTO NewData (
        stock_symbol,
        at_date,
        open_price,
        close_price,
        high_price,
        low_price,
        trade_volume
      )
      VALUES (
        ${stock_symbol},
        ${at_date},
        ${open_price ?? null},
        ${close_price},
        ${high_price ?? null},
        ${low_price ?? null},
        ${trade_volume}
      )
      RETURNING stock_symbol, at_date;
    `);
    await invalidatePriceStats(tx, stock_symbol);
    return inserted;
  });
}

export async function getCloseHistory(stock_symbol, from_date, to_date) {
  validateDateRange(from_date, to_date);

  return await db.query(sql`
    SELECT at_date, close_price
    FROM Data
    WHERE stock_symbol = ${stock_symbol}
      AND at_date >= ${from_date}
      AND at_date <= ${to_date}
    ORDER BY at_date;
  `);
}

export async function getPortfolioCloseHistory(user_id, portfolio_id, stock_symbol, from_date, to_date) {
  validateDateRange(from_date, to_date);
  const rows = await db.query(sql`
    SELECT h.stock_symbol, d.at_date, d.close_price
    FROM Portfolios p
    LEFT JOIN PortfolioHoldings h
      ON h.portfolio_id = p.id AND h.stock_symbol = ${stock_symbol}
    LEFT JOIN Data d
      ON d.stock_symbol = h.stock_symbol
      AND d.at_date >= ${from_date}
      AND d.at_date <= ${to_date}
    WHERE p.id = ${portfolio_id} AND p.user_id = ${user_id}
    ORDER BY d.at_date;
  `);
  if (rows.length === 0) {
    throw new Error("Invalid portfolio");
  }
  if (rows[0].stock_symbol === null) {
    throw new Error("Stock is not held in this portfolio");
  }
  return rows.filter(row => row.at_date !== null)
    .map(({ at_date, close_price }) => ({ at_date, close_price }));
}
