import { db, sql } from '../client.js';
import { dateNumber, validateDateRange } from './date_validation.js';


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

    return await tx.query(sql`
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
  });
}
